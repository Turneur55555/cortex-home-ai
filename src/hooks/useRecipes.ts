import { useQuery } from "@tanstack/react-query";
import type { Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { useUserMutation } from "@/hooks/useUserMutation";
import { useAuth } from "@/hooks/use-auth";
import type { MacroTotals } from "@/lib/nutrition/recipes";
import {
  requestRecipeImport,
  type ImportedRecipe,
  type RecipeSourceKind,
} from "@/lib/nutrition/recipeImport";
import { entityKey, getOfflineDb } from "@/lib/offline/db";
import { getIsOnline } from "@/lib/offline/networkStatus";
import { readMarker } from "@/lib/offline/confirmedWrites";
import { createOfflineRepository, hydrateEntitiesFromServer } from "@/lib/offline/repository";
import { OFFLINE_FIRST_QUERY_OPTIONS } from "@/lib/offline/offlineQuery";
import { fetchAllRowsForIds } from "@/lib/supabase/pagedRead";

/**
 * CRUD des recettes Nutrition V2 (react-query) — offline-first (cf.
 * src/lib/offline/) pour `recipes` + `recipe_ingredients` : lecture/écriture
 * toujours locales (IndexedDB) d'abord, synchronisation vers Supabase en
 * arrière-plan via la sync queue. La duplication et la réanalyse IA
 * (`useDuplicateRecipe`/`useReanalyzeRecipe`) nécessitent Internet (edge
 * function / lecture serveur fraîche) et restent en ligne uniquement, avec
 * un message clair si utilisées hors connexion.
 */

export type Recipe = Tables<"recipes">;

type RecipeIngredient = Tables<"recipe_ingredients">;

export interface RecipeWithMacros extends Recipe {
  ingredients: RecipeIngredient[];
  perServingMacros: MacroTotals;
}

export const RECIPES_KEY = ["recipes"] as const;
const recipeKey = (id: string) => ["recipe", id] as const;

const recipesRepo = createOfflineRepository("recipes");
const ingredientsRepo = createOfflineRepository("recipe_ingredients");

export function useRecipes() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: [...RECIPES_KEY, userId],
    enabled: !!userId,
    queryFn: async (): Promise<Recipe[]> => {
      if (!userId) return [];
      await recipesRepo.refresh(userId, () =>
        supabase
          .from("recipes")
          .select("*")
          .eq("user_id", userId)
          .order("is_favorite", { ascending: false })
          .order("name", { ascending: true }),
      );
      const local = await recipesRepo.list(userId);
      return [...local].sort((a, b) => {
        if (a.is_favorite !== b.is_favorite) return a.is_favorite ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    },
  });
}

/** Rapatrie les ingrédients de ces recettes. Best effort : en cas d'échec, le store local fait foi.
 *  La lecture étant complète, un ingrédient supprimé sur un autre appareil l'est aussi ici. */
async function refreshIngredients(userId: string, recipeIds: string[]): Promise<void> {
  if (!getIsOnline()) return;
  const marker = readMarker();
  try {
    const rows = await fetchAllRowsForIds<RecipeIngredient>(
      recipeIds,
      (ids) =>
        supabase
          .from("recipe_ingredients")
          .select("*", { count: "exact" })
          .in("recipe_id", ids)
          .order("id"),
      { label: "recipe_ingredients" },
    );
    await hydrateEntitiesFromServer("recipe_ingredients", userId, rows, {
      marker,
      reconcileWithin: (row) => recipeIds.includes(row.recipe_id),
    });
  } catch (error) {
    console.error("[recipes] ingrédients non rafraîchis :", error);
  }
}

/** Toutes les lignes du store local, doublons compris. */
async function localIngredients(userId: string, recipeIds: string[]): Promise<RecipeIngredient[]> {
  return (await ingredientsRepo.list(userId)).filter((i) => recipeIds.includes(i.recipe_id));
}

/**
 * Ingrédients de ces recettes, à jour, dans l'ordre. Une position n'a qu'un ingrédient, le plus
 * récent : d'anciens imports ont enregistré chaque ingrédient deux fois.
 */
export async function listRecipeIngredients(
  userId: string,
  recipeIds: string[],
): Promise<RecipeIngredient[]> {
  await refreshIngredients(userId, recipeIds);
  const byPosition = new Map<string, RecipeIngredient>();
  for (const row of await localIngredients(userId, recipeIds)) {
    const position = `${row.recipe_id}:${row.sort_order}`;
    const kept = byPosition.get(position);
    if (!kept || row.created_at > kept.created_at) byPosition.set(position, row);
  }
  return [...byPosition.values()].sort((a, b) => a.sort_order - b.sort_order);
}

/** Recette et ingrédients. Les macros par portion sont figées à l'import. */
export async function readRecipe(id: string, userId: string): Promise<RecipeWithMacros> {
  await ensureRecipeHydrated(id, userId);
  const recipe = await recipesRepo.get(id);
  if (!recipe) throw new Error("Recette introuvable (hors connexion et jamais synchronisée)");
  const ingredients = await listRecipeIngredients(userId, [id]);
  return {
    ...recipe,
    ingredients,
    perServingMacros: {
      calories: recipe.per_serving_calories ?? 0,
      protein: recipe.per_serving_proteins ?? 0,
      carbs: recipe.per_serving_carbs ?? 0,
      fat: recipe.per_serving_fats ?? 0,
    },
  };
}

export function useRecipe(id: string | null | undefined) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  return useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: recipeKey(id ?? "none"),
    enabled: !!id && !!userId,
    queryFn: () => readRecipe(id as string, userId as string),
  });
}

export interface RecipeIngredientPatch {
  name: string;
  quantity: number | null;
  unit: string | null;
  grams: number | null;
  category?: string | null;
}

interface RecipeUpdatePatch {
  id: string;
  name?: string;
  servings?: number;
  per_serving_calories?: number;
  per_serving_proteins?: number;
  per_serving_carbs?: number;
  per_serving_fats?: number;
  per_serving_fiber?: number;
  tags?: string[];
  ai_summary?: string | null;
  prep_minutes?: number | null;
  cook_minutes?: number | null;
  /** Si fourni, remplace intégralement les ingrédients existants (delete + insert). */
  ingredients?: RecipeIngredientPatch[];
}

/**
 * Garantit qu'une recette existe en local (IndexedDB) avant tout `update()`
 * offline-first. Nécessaire pour les recettes créées CÔTÉ SERVEUR (edge
 * function `recipe-import`, import Instagram) : leur `id` n'est jamais passé
 * par `recipesRepo.create()` ni par une lecture (`useRecipe`/`useRecipes`)
 * qui hydraterait le store local — sans ce garde-fou, le premier
 * `recipesRepo.update()` sur une telle recette échoue avec "entité
 * introuvable" alors que la donnée existe bel et bien côté serveur et que
 * l'appareil est en ligne (bug diagnostiqué : RecipeImportSheet.saveToRecipes
 * appelle updateRecipe.mutate() juste après la création serveur, sans
 * hydratation préalable). Ne fait RIEN si déjà hydratée localement (cas
 * normal, immense majorité des appels) ; ne fait RIEN non plus hors
 * connexion — `recipesRepo.update()` échoue alors avec son message clair
 * existant, comportement inchangé et voulu (jamais vue localement +
 * vraiment hors ligne = échec légitime, pas un bug).
 */
export async function ensureRecipeHydrated(id: string, userId: string): Promise<void> {
  const local = await recipesRepo.get(id);
  if (local || !getIsOnline()) return;
  const marker = readMarker();
  const { data, error } = await supabase.from("recipes").select("*").eq("id", id).single();
  if (error || !data) return;
  await hydrateEntitiesFromServer("recipes", userId, [data as Recipe], { marker });
}

/** Retire tous les ingrédients d'une recette. Après un import, ils n'existent encore que sur le
 *  serveur : sans les rapatrier d'abord, les remplacer les doublerait. */
export async function removeIngredients(recipeId: string, userId: string): Promise<void> {
  let existing = await localIngredients(userId, [recipeId]);
  if (existing.length === 0) {
    await refreshIngredients(userId, [recipeId]);
    existing = await localIngredients(userId, [recipeId]);
  }
  for (const ing of existing) await ingredientsRepo.remove(ing.id, userId);
}

/** Modifie une recette (titre/portions/macros/ingrédients) — pour la fiche recette (module Recettes). */
export function useUpdateRecipe() {
  return useUserMutation(
    async (userId, { id, ingredients, ...patch }: RecipeUpdatePatch) => {
      await ensureRecipeHydrated(id, userId);
      if (Object.keys(patch).length > 0) {
        await recipesRepo.update(id, userId, patch as Partial<Recipe>);
      }
      if (ingredients) {
        await removeIngredients(id, userId);
        for (let idx = 0; idx < ingredients.length; idx += 1) {
          const ing = ingredients[idx];
          await ingredientsRepo.create(userId, {
            recipe_id: id,
            item_id: null,
            name: ing.name,
            quantity: ing.quantity,
            unit: ing.unit,
            grams: ing.grams,
            category: ing.category ?? null,
            sort_order: idx,
          });
        }
      }
      return id;
    },
    { success: "Recette mise à jour", invalidates: (id) => [RECIPES_KEY, recipeKey(id)] },
  );
}

export function useToggleRecipeFavorite() {
  return useUserMutation(
    async (userId, { id, isFavorite }: { id: string; isFavorite: boolean }) => {
      await recipesRepo.update(id, userId, { is_favorite: isFavorite });
      return { id, isFavorite };
    },
    {
      success: ({ isFavorite }) => (isFavorite ? "Ajoutée aux favoris" : "Retirée des favoris"),
      invalidates: ({ id }) => [RECIPES_KEY, recipeKey(id)],
    },
  );
}

export function useDeleteRecipe() {
  return useUserMutation(
    async (userId, id: string) => {
      // Cascade locale des ingrédients : le serveur le fait déjà via
      // ON DELETE CASCADE, ici on nettoie juste le store local pour ne pas
      // laisser des entités orphelines (pas d'opération de sync séparée
      // nécessaire pour elles).
      const existing = await localIngredients(userId, [id]);
      const idbDb = await getOfflineDb();
      for (const ing of existing) {
        await idbDb.delete("entities", entityKey("recipe_ingredients", ing.id));
      }
      await recipesRepo.remove(id, userId);
      return id;
    },
    { success: "Recette supprimée", invalidates: [RECIPES_KEY] },
  );
}

/** Duplique une recette (nouvelle ligne `recipes` + copie des ingrédients) — jamais de source_url (évite un doublon de dédoublonnage import). Nécessite une connexion (lecture serveur fraîche + insertion immédiate). */
export function useDuplicateRecipe() {
  return useUserMutation(
    async (userId, id: string): Promise<string> => {
      if (!getIsOnline()) {
        throw new Error("Dupliquer une recette nécessite une connexion Internet.");
      }
      const original = await readRecipe(id, userId);

      const { data: inserted, error: insErr } = await supabase
        .from("recipes")
        .insert({
          user_id: userId,
          name: `${original.name} (copie)`,
          servings: original.servings,
          prep_minutes: original.prep_minutes,
          cook_minutes: original.cook_minutes,
          instructions: original.instructions,
          tags: original.tags,
          source_kind: null,
          source_url: null,
          source_image_url: original.source_image_url,
          source_description: original.source_description,
          ai_summary: original.ai_summary,
          source_author: original.source_author,
          confidence: original.confidence,
          notes: original.notes,
          per_serving_calories: original.per_serving_calories,
          per_serving_proteins: original.per_serving_proteins,
          per_serving_carbs: original.per_serving_carbs,
          per_serving_fats: original.per_serving_fats,
          per_serving_fiber: original.per_serving_fiber,
        })
        .select("id")
        .single();
      if (insErr || !inserted) throw insErr ?? new Error("Duplication impossible");
      const newId = (inserted as { id: string }).id;

      if (original.ingredients.length > 0) {
        const rows = original.ingredients.map((ing) => ({
          recipe_id: newId,
          user_id: userId,
          item_id: ing.item_id,
          name: ing.name,
          quantity: ing.quantity,
          unit: ing.unit,
          grams: ing.grams,
          category: ing.category,
          sort_order: ing.sort_order,
        }));
        const { error: ingErr } = await supabase.from("recipe_ingredients").insert(rows);
        if (ingErr) throw ingErr;
      }
      return newId;
    },
    { success: "Recette dupliquée", invalidates: [RECIPES_KEY] },
  );
}

interface ReanalyzeArgs {
  recipeId: string;
  sourceKind: RecipeSourceKind;
  sourceUrl: string;
}

/**
 * "Réanalyser la recette" — repart du lien Instagram enregistré et relance
 * tout le pipeline (edge function `recipe-import`, `reanalyze: true` :
 * ignore le cache/l'association existante, voir recipe-import-handler.ts).
 * Nécessite une connexion (appel edge function IA) — message clair sinon.
 * Ne modifie PAS `recipes` — retourne la fiche fraîche pour que l'appelant
 * (RecipeDetailSheet) l'affiche en comparaison et laisse l'utilisateur
 * décider via `useUpdateRecipe` de l'appliquer ou non. L'historique de
 * réanalyse (compteur + date), lui, est mis à jour côté serveur à chaque
 * appel, qu'elle soit appliquée ou non — d'où l'invalidation de la recette.
 */
export function useReanalyzeRecipe() {
  return useUserMutation(
    async (
      _userId,
      { recipeId, sourceKind, sourceUrl }: ReanalyzeArgs,
    ): Promise<ImportedRecipe> => {
      if (!getIsOnline()) {
        throw new Error("Réanalyser une recette nécessite une connexion Internet.");
      }
      return requestRecipeImport(
        { source: sourceKind, url: sourceUrl, reanalyze: { recipeId } },
        "La réanalyse a échoué.",
      );
    },
    { invalidates: (_result, { recipeId }) => [recipeKey(recipeId)] },
  );
}
