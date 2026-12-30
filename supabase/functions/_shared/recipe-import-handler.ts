// Orchestration de POST /recipe-import — extrait de recipe-import/index.ts
// pour être testable directement (aucune dépendance à `Deno.serve`/`Deno.env`
// ici, uniquement des dépendances injectées) : voir
// recipe-import.e2e.test.ts pour la campagne de validation qui l'exerce avec
// un client Supabase et un `fetch` simulés (pas de session Deno disponible
// dans ce sandbox pour un vrai test HTTP bout en bout).
//
// Pipeline :
//   SOURCE_HANDLERS[source].validate()
//     -> findUserRecipe()          (déjà associée à CET utilisateur ?)
//     -> findCachedRecipe()        (déjà analysée par N'IMPORTE QUEL utilisateur ?)
//     -> handler.run()             (cache miss uniquement : Provider -> Parser -> Engine)
//     -> saveCachedRecipe()        (cache miss uniquement)
//     -> createUserRecipeFromExtraction()
//
// Sources : seul "instagram" a un pipeline réel aujourd'hui
// (recipe-import-instagram.ts). Les autres sont déclarées avec `null` dans
// SOURCE_HANDLERS — ajouter une source future = une entrée ici, rien d'autre.
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkRateLimit, recordRateLimit } from "./rate-limit.ts";
import {
  RecipeImportError,
  type RecipeExtraction,
  type RecipeSourceKind,
  type SourceHandler,
} from "./recipe-import.ts";
import { instagramSourceHandler } from "./recipe-import-instagram.ts";
import {
  bumpReanalysisHistory,
  createUserRecipeFromExtraction,
  findCachedRecipe,
  findUserRecipe,
  saveCachedRecipe,
} from "./recipe-db.ts";

const SOURCE_HANDLERS: Record<RecipeSourceKind, SourceHandler | null> = {
  instagram: instagramSourceHandler,
  tiktok: null,
  "youtube-shorts": null,
  "local-video": null,
  photo: null,
  "recipe-url": null,
};

const SOURCE_LABELS: Record<RecipeSourceKind, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  "youtube-shorts": "YouTube Shorts",
  "local-video": "Vidéo locale",
  photo: "Photo",
  "recipe-url": "Site de recettes",
};

function isRecipeSourceKind(v: unknown): v is RecipeSourceKind {
  return typeof v === "string" && Object.hasOwn(SOURCE_HANDLERS, v);
}

interface RecipeImportDeps {
  /** Client Supabase authentifié comme l'utilisateur courant (RLS active). */
  userSupa: SupabaseClient;
  /** Client service_role (bypass RLS) pour le cache global — `null` si la clé n'est pas configurée (dégrade sans cache global). */
  admin: SupabaseClient | null;
  userId: string;
  geminiApiKey: string | null;
  openaiApiKey: string | null;
}

const refuse = (message: string) => new RecipeImportError("server_error", message);

/** Corps de réponse : le résultat, ou `{ error, code }` — toujours HTTP 200 côté appelant. */
async function answer(
  run: () => Promise<Record<string, unknown>>,
): Promise<Record<string, unknown>> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof RecipeImportError) {
      console.error("[recipe-import]", e.code, e.message);
      return { error: e.message, code: e.code };
    }
    console.error("[recipe-import] erreur imprévue :", e);
    return { error: "Erreur inattendue lors de l'import. Réessaie.", code: "server_error" };
  }
}

/** Vérifie la demande ; renvoie la source, le lien normalisé et de quoi analyser le post. */
function readRequest(body: Record<string, unknown>, deps: RecipeImportDeps) {
  const { geminiApiKey, openaiApiKey, userSupa, admin, userId } = deps;
  if (!geminiApiKey) throw refuse("Service IA indisponible (aucune clé API configurée).");

  const { source } = body;
  const input = body.input as { kind?: unknown; value?: unknown } | undefined;
  if (!isRecipeSourceKind(source)) throw refuse("Source inconnue.");
  if (input?.kind !== "url" || typeof input.value !== "string" || !input.value.trim()) {
    throw refuse("Entrée invalide (lien attendu).");
  }
  const handler = SOURCE_HANDLERS[source];
  if (!handler) {
    throw refuse(
      `${SOURCE_LABELS[source]} arrive bientôt. Pour l'instant, seul Instagram est disponible.`,
    );
  }
  const sourceUrl = handler.validate(input.value);

  /** Analyse le post par l'IA et range le résultat dans le cache partagé. */
  const analyze = async (): Promise<RecipeExtraction> => {
    const rl = await checkRateLimit(userSupa, userId, "recipe_import", 10);
    if (!rl.ok) {
      throw refuse(`Limite atteinte (${rl.count}/10 imports par heure). Réessaie plus tard.`);
    }
    const extraction = await handler.run(sourceUrl, { geminiApiKey, openaiApiKey });
    if (admin) await saveCachedRecipe(admin, source, sourceUrl, extraction);
    await recordRateLimit(userSupa, userId, "recipe_import");
    return extraction;
  };

  return { source, sourceUrl, analyze };
}

export function handleRecipeImport(
  body: Record<string, unknown>,
  deps: RecipeImportDeps,
): Promise<Record<string, unknown>> {
  return answer(async () => {
    const { source, sourceUrl, analyze } = readRequest(body, deps);
    const { userSupa, admin, userId } = deps;
    const recipe = (extraction: RecipeExtraction, recipeId: string) => ({
      ...extraction,
      sourceKind: source,
      sourceUrl,
      recipeId,
    });

    // 1) Déjà associée à CET utilisateur ? Aucun coût, aucun risque de doublon.
    const mine = await findUserRecipe(userSupa, userId, sourceUrl);
    if (mine) return { recipe: recipe(mine.extraction, mine.id), cached: true };

    // 2) Déjà analysée par N'IMPORTE QUEL utilisateur ? Ni IA, ni recalcul des macros.
    const cached = admin && (await findCachedRecipe(admin, source, sourceUrl));
    const extraction = cached ?? (await analyze());

    // 3) Association pour cet utilisateur : une écriture en base, jamais d'appel IA.
    const recipeId = await createUserRecipeFromExtraction(
      userSupa,
      userId,
      source,
      sourceUrl,
      extraction,
    );
    return { recipe: recipe(extraction, recipeId), cached: cached !== null };
  });
}

/**
 * « Réanalyser la recette » : relance l'analyse depuis le lien enregistré, sans lire ni le cache ni la
 * recette existante. Ne touche JAMAIS `recipes`/`recipe_ingredients` : la fiche retournée n'est
 * appliquée par l'application que si l'utilisateur la valide. Le cache partagé et l'historique de
 * réanalyse sont mis à jour à chaque tentative.
 */
export function handleRecipeReanalyze(
  body: Record<string, unknown>,
  deps: RecipeImportDeps,
): Promise<Record<string, unknown>> {
  return answer(async () => {
    const { source, sourceUrl, analyze } = readRequest(body, deps);
    const extraction = await analyze();
    const recipeId = typeof body.recipeId === "string" && body.recipeId ? body.recipeId : null;
    if (recipeId) await bumpReanalysisHistory(deps.userSupa, recipeId);
    return { recipe: { ...extraction, sourceKind: source, sourceUrl, recipeId } };
  });
}
