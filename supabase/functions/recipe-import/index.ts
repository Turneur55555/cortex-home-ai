// Point d'entrée unique de l'import de recettes — POST /recipe-import.
// Le frontend ne connaît jamais l'implémentation propre à une source : il
// envoie { source, input } et reçoit toujours la même forme de réponse.
// Corps { ..., reanalyze: true } bascule vers `handleRecipeReanalyze`
// ("Réanalyser la recette" — repart du lien enregistré, ignore le cache).
//
// Ce fichier ne fait que : CORS, auth Supabase, lecture des secrets d'env,
// parsing du corps HTTP. Toute la logique métier (dédoublonnage, cache
// global, dispatch par source, persistance) vit dans
// ../_shared/recipe-import-handler.ts — testable sans `Deno.serve`/`Deno.env`
// (voir recipe-import.e2e.test.ts).
import { adminClient, readBody, requireUser, serve } from "../_shared/edge.ts";
import { handleRecipeImport, handleRecipeReanalyze } from "../_shared/recipe-import-handler.ts";

serve(
  "recipe-import",
  {
    crash: "Erreur inattendue lors de l'import. Réessaie.",
    alwaysOk: true,
    errorFields: { code: "server_error" },
  },
  async (req) => {
    const { supa, userId } = await requireUser(req);
    const body = await readBody(req);
    const handle = body.reanalyze === true ? handleRecipeReanalyze : handleRecipeImport;
    return handle(body, {
      userSupa: supa,
      // SEUL moyen de lire et d'écrire le cache partagé entre utilisateurs (recipe_import_cache n'a
      // volontairement aucune policy). Sans la clé, l'import marche sans ce cache.
      admin: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ? adminClient() : null,
      userId,
      geminiApiKey: Deno.env.get("GEMINI_API_KEY") ?? null,
      openaiApiKey: Deno.env.get("OPENAI_API_KEY") ?? null,
    });
  },
);
