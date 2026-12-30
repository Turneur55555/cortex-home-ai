// Étape "Database" du pipeline — toute la persistance de recipe-import en un
// seul endroit, en deux couches :
//
// 1. Cache GLOBAL (`recipe_import_cache`, tous utilisateurs confondus, clé =
//    (source_kind, source_url)) — écrit avec la clé service_role (bypass RLS,
//    voir migration). Une publication n'est analysée par l'IA qu'UNE SEULE
//    FOIS, jamais par utilisateur.
// 2. Association PAR UTILISATEUR (`recipes`/`recipe_ingredients`, RLS
//    user_id = auth.uid(), inchangé depuis la V2) — chaque utilisateur garde
//    sa propre ligne `recipes` (consommée telle quelle par useRecipes.ts et
//    le carnet). Quand la recette est déjà en
//    cache global, cette association est une copie DB pure depuis le cache :
//    aucun appel IA, aucun recalcul de macros, aucune recréation
//    d'ingrédients par l'IA (seulement des lignes `recipe_ingredients`
//    propres à l'utilisateur, copiées depuis le cache — nécessaires pour que
//    ses propres écrans fonctionnent sans changement).
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  RecipeImportError,
  type RecipeExtraction,
  type RecipeSourceKind,
} from "./recipe-import.ts";
import { LANGUAGE_RULE_VERSION } from "./recipe-language.ts";

/** Colonnes communes à `recipes` et `recipe_import_cache`. */
const EXTRACTION_COLUMNS =
  "servings, confidence, notes, source_image_url, source_description, ai_summary, instructions, source_author, prep_minutes, cook_minutes, tags, per_serving_calories, per_serving_proteins, per_serving_carbs, per_serving_fats, per_serving_fiber";

interface ExtractionRow {
  servings: number;
  confidence: number | null;
  notes: string | null;
  source_image_url: string | null;
  source_description: string | null;
  ai_summary: string | null;
  instructions: string | null;
  source_author: string | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
  tags: string[] | null;
  per_serving_calories: number | null;
  per_serving_proteins: number | null;
  per_serving_carbs: number | null;
  per_serving_fats: number | null;
  per_serving_fiber: number | null;
}

function toExtraction(
  row: ExtractionRow,
  title: string,
  ingredients: RecipeExtraction["ingredients"],
): RecipeExtraction {
  return {
    title,
    imageUrl: row.source_image_url,
    servings: row.servings,
    confidence: row.confidence ?? 0.5,
    perServing: {
      calories: row.per_serving_calories ?? 0,
      proteins: row.per_serving_proteins ?? 0,
      carbs: row.per_serving_carbs ?? 0,
      fats: row.per_serving_fats ?? 0,
      fiber: row.per_serving_fiber ?? 0,
    },
    ingredients,
    notes: row.notes ?? "",
    originalCaption: row.source_description,
    aiSummary: row.ai_summary,
    instructions: row.instructions,
    authorHandle: row.source_author,
    prepMinutes: row.prep_minutes,
    cookMinutes: row.cook_minutes,
    tags: row.tags ?? [],
  };
}

function toRow(extraction: RecipeExtraction): ExtractionRow {
  return {
    servings: extraction.servings,
    confidence: extraction.confidence,
    notes: extraction.notes || null,
    source_image_url: extraction.imageUrl,
    source_description: extraction.originalCaption,
    ai_summary: extraction.aiSummary,
    instructions: extraction.instructions,
    source_author: extraction.authorHandle,
    prep_minutes: extraction.prepMinutes,
    cook_minutes: extraction.cookMinutes,
    tags: extraction.tags.length > 0 ? extraction.tags : null,
    per_serving_calories: extraction.perServing.calories,
    per_serving_proteins: extraction.perServing.proteins,
    per_serving_carbs: extraction.perServing.carbs,
    per_serving_fats: extraction.perServing.fats,
    per_serving_fiber: extraction.perServing.fiber,
  };
}

// ─── Association par utilisateur (recipes / recipe_ingredients) ──────────────

/** Recette déjà importée par CET utilisateur pour ce lien exact — évite de recréer une association en double. */
export async function findUserRecipe(
  supa: SupabaseClient,
  userId: string,
  sourceUrl: string,
): Promise<{ id: string; extraction: RecipeExtraction } | null> {
  const { data: recipe, error } = await supa
    .from("recipes")
    .select(`id, name, ${EXTRACTION_COLUMNS}`)
    .eq("user_id", userId)
    .eq("source_url", sourceUrl)
    .maybeSingle<ExtractionRow & { id: string; name: string }>();
  if (error || !recipe) return null;

  const { data: ingredients } = await supa
    .from("recipe_ingredients")
    .select("name, quantity, unit, grams, category")
    .eq("recipe_id", recipe.id)
    .order("sort_order", { ascending: true });

  return {
    id: recipe.id,
    extraction: toExtraction(
      recipe,
      recipe.name,
      (ingredients ?? []).map((i) => ({
        ...i,
        quantity: i.quantity ?? 0,
        unit: i.unit ?? "pièce",
        category: i.category ?? null,
      })),
    ),
  };
}

/**
 * Crée la recette + ses ingrédients POUR CET UTILISATEUR à partir d'une
 * `RecipeExtraction` déjà calculée (fraîche ou depuis le cache global) — pure
 * écriture DB, jamais d'appel IA ici. Aucun enregistrement incomplet : si les
 * ingrédients échouent, la recette orpheline est retirée avant de relancer
 * l'erreur.
 */
export async function createUserRecipeFromExtraction(
  supa: SupabaseClient,
  userId: string,
  source: RecipeSourceKind,
  sourceUrl: string,
  extraction: RecipeExtraction,
): Promise<string> {
  const { data: inserted, error: insertErr } = await supa
    .from("recipes")
    .insert({
      user_id: userId,
      source_kind: source,
      source_url: sourceUrl,
      name: extraction.title,
      ...toRow(extraction),
    })
    .select("id")
    .single();

  if (insertErr || !inserted) {
    // 23505 = violation de la contrainte unique (user_id, source_url) — un import
    // concurrent (double clic, deux onglets) a déjà créé l'association : on la
    // réutilise plutôt que d'échouer.
    if ((insertErr as { code?: string } | null)?.code === "23505") {
      const existing = await findUserRecipe(supa, userId, sourceUrl);
      if (existing) return existing.id;
    }
    throw new RecipeImportError(
      "server_error",
      "Recette analysée mais impossible à enregistrer. Réessaie.",
    );
  }

  const recipeId = (inserted as { id: string }).id;

  if (extraction.ingredients.length > 0) {
    const rows = extraction.ingredients.map((ing, idx) => ({
      recipe_id: recipeId,
      user_id: userId,
      name: ing.name,
      quantity: ing.quantity,
      unit: ing.unit,
      grams: ing.grams,
      category: ing.category,
      sort_order: idx,
    }));
    const { error: ingErr } = await supa.from("recipe_ingredients").insert(rows);
    if (ingErr) {
      console.error("[recipe-db] recipe_ingredients insert failed, rolling back recipe:", ingErr);
      await supa.from("recipes").delete().eq("id", recipeId);
      throw new RecipeImportError(
        "server_error",
        "Recette analysée mais impossible à enregistrer complètement. Réessaie.",
      );
    }
  }

  return recipeId;
}

/**
 * Historique de réanalyse — incrémenté à CHAQUE relance du pipeline pour une
 * recette existante (indépendamment du fait que l'utilisateur applique ou
 * non le résultat ensuite). Lecture-puis-écriture (pas d'atomicité forte :
 * usage mono-utilisateur, clic manuel — un compteur légèrement sous-estimé
 * en cas de double-clic simultané est un risque acceptable).
 */
export async function bumpReanalysisHistory(supa: SupabaseClient, recipeId: string): Promise<void> {
  const { data } = await supa
    .from("recipes")
    .select("reanalysis_count")
    .eq("id", recipeId)
    .maybeSingle();
  const count = (data as { reanalysis_count?: number } | null)?.reanalysis_count ?? 0;
  const { error } = await supa
    .from("recipes")
    .update({ reanalysis_count: count + 1, last_reanalyzed_at: new Date().toISOString() })
    .eq("id", recipeId);
  if (error) console.error("[recipe-db] bumpReanalysisHistory failed (non-fatal):", error);
}

// ─── Cache global (service_role, tous utilisateurs) ───────────────────────────

/**
 * Recette déjà analysée par n'importe quel utilisateur pour ce lien — évite de
 * rappeler l'IA. Une entrée écrite avec une version de règle de langue
 * ANTÉRIEURE (fiche potentiellement restée en anglais/espagnol) est considérée
 * comme non conforme : elle est ignorée ici, ce qui déclenche une réanalyse par
 * le pipeline courant, puis son remplacement par la version française
 * (`saveCachedRecipe`, upsert sur (source_kind, source_url)).
 */
export async function findCachedRecipe(
  admin: SupabaseClient,
  source: RecipeSourceKind,
  sourceUrl: string,
): Promise<RecipeExtraction | null> {
  const { data, error } = await admin
    .from("recipe_import_cache")
    .select(`title, ingredients, ${EXTRACTION_COLUMNS}`)
    .eq("source_kind", source)
    .eq("source_url", sourceUrl)
    .gte("language_rule_version", LANGUAGE_RULE_VERSION)
    .maybeSingle<
      ExtractionRow & { title: string; ingredients: RecipeExtraction["ingredients"] | null }
    >();
  if (error || !data) return null;
  return toExtraction(data, data.title, data.ingredients ?? []);
}

/**
 * Écrit le résultat d'une analyse fraîche dans le cache global. Upsert sur
 * (source_kind, source_url) : une entrée existante mais NON CONFORME à la
 * règle de langue courante (version antérieure, fiche restée en anglais) est
 * remplacée par la version française fraîchement analysée — c'est exactement
 * le mécanisme de migration du cache, et celui de « Réanalyser la recette ».
 * Non-fatal : un échec d'écriture cache ne fait jamais échouer l'import.
 */
export async function saveCachedRecipe(
  admin: SupabaseClient,
  source: RecipeSourceKind,
  sourceUrl: string,
  extraction: RecipeExtraction,
): Promise<void> {
  const { error } = await admin.from("recipe_import_cache").upsert(
    {
      source_kind: source,
      source_url: sourceUrl,
      title: extraction.title,
      ingredients: extraction.ingredients,
      ...toRow(extraction),
      // Une entrée d'une version antérieure n'est plus lue (voir findCachedRecipe).
      language_rule_version: LANGUAGE_RULE_VERSION,
    },
    { onConflict: "source_kind,source_url" },
  );
  if (error) console.error("[recipe-db] cache upsert failed (non-fatal):", error);
}
