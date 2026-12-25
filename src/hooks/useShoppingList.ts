import { useQuery } from "@tanstack/react-query";
import type { Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { buildShoppingList, type ShoppingLine } from "@/lib/nutrition/shoppingList";
import { resolveIngredientCategory } from "@/lib/nutrition/ingredientCategory";
import type { IngredientCategory } from "@/lib/nutrition/recipeImport/types";
import { createOfflineRepository } from "@/lib/offline/repository";
import { listMealPlans } from "@/hooks/useMealPlan";
import { useUserMutation } from "@/hooks/useUserMutation";
import { useAuth } from "@/hooks/use-auth";
import { OFFLINE_FIRST_QUERY_OPTIONS } from "@/lib/offline/offlineQuery";

/**
 * Liste de courses, depuis des recettes choisies ou depuis le planning de la semaine. Offline-first
 * (cf. src/lib/offline/). L'identité vient de `useAuth()`, jamais de `supabase.auth.getUser()` : cet
 * appel est toujours réseau et viderait la liste hors connexion.
 */

const shoppingListKey = ["shopping_list"] as const;

export type ShoppingListItem = Tables<"shopping_list">;

const shoppingListRepo = createOfflineRepository("shopping_list");
const recipeIngredientsRepo = createOfflineRepository("recipe_ingredients");

async function listIngredients(userId: string, recipeIds: string[]) {
  await recipeIngredientsRepo.refresh(userId, () =>
    supabase.from("recipe_ingredients").select("*").in("recipe_id", recipeIds),
  );
  return (await recipeIngredientsRepo.list(userId)).filter((i) => recipeIds.includes(i.recipe_id));
}

/** Ingrédients de plusieurs recettes, fusionnés et rangés par rayon. Leurs quantités valent pour la
 *  recette entière, pas par portion. */
export function useRecipesShoppingPreview(recipeIds: string[]) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  return useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: ["shopping_list_recipes_preview", [...recipeIds].sort().join(","), userId],
    enabled: recipeIds.length > 0 && !!userId,
    queryFn: async (): Promise<ShoppingLine[]> => {
      if (!userId) return [];
      const ingredients = await listIngredients(userId, recipeIds);
      return buildShoppingList(
        ingredients.map(({ name, unit, quantity, category }) => ({
          name,
          unit,
          quantity,
          servings: 1,
          category: resolveIngredientCategory(name, category as IngredientCategory | null),
        })),
      );
    },
  });
}

/** Ingrédients des recettes planifiées entre deux dates, multipliés par leurs portions. `null` : rien
 *  n'est calculé. */
export function useMealPlanShoppingPreview(range: { start: string; end: string } | null) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  return useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: ["shopping_list_preview", range?.start, range?.end, userId],
    enabled: !!range && !!userId,
    queryFn: async (): Promise<ShoppingLine[]> => {
      if (!range || !userId) return [];
      const plans = await listMealPlans(userId, range.start, range.end);
      const recipeIds = [...new Set(plans.flatMap((p) => p.recipe_id ?? []))];
      if (recipeIds.length === 0) return [];
      const ingredients = await listIngredients(userId, recipeIds);
      return buildShoppingList(
        plans.flatMap(({ recipe_id, servings }) =>
          ingredients
            .filter((i) => i.recipe_id === recipe_id)
            .map(({ name, unit, quantity }) => ({ name, unit, quantity, servings })),
        ),
      );
    },
  });
}

/** Ajoute des lignes à la liste de courses. */
export function useSaveShoppingList() {
  return useUserMutation(
    async (userId, lines: ShoppingLine[]) => {
      for (const line of lines) {
        await shoppingListRepo.create(userId, {
          ...line,
          done: false,
          added_at: new Date().toISOString(),
        });
      }
    },
    {
      success: (_result, lines) => `${lines.length} article(s) ajouté(s) à la liste de courses`,
      invalidates: [shoppingListKey],
    },
  );
}

/** Liste de courses persistée de l'utilisateur, groupable par catégorie côté UI. */
export function useShoppingList() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  return useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: [...shoppingListKey, userId],
    enabled: !!userId,
    queryFn: async (): Promise<ShoppingListItem[]> => {
      if (!userId) return [];

      await shoppingListRepo.refresh(userId, () =>
        supabase
          .from("shopping_list")
          .select("*")
          .order("done", { ascending: true })
          .order("added_at", { ascending: false }),
      );

      const local = await shoppingListRepo.list(userId);
      return [...local].sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return b.added_at.localeCompare(a.added_at);
      });
    },
  });
}

export function useToggleShoppingItem() {
  return useUserMutation(
    async (userId, { id, done }: { id: string; done: boolean }) => {
      await shoppingListRepo.update(id, userId, { done });
    },
    { invalidates: [shoppingListKey] },
  );
}

/** Retire toutes les lignes cochées (achetées) d'un coup. */
export function useClearBoughtItems() {
  return useUserMutation(
    async (userId) => {
      const local = await shoppingListRepo.list(userId);
      const bought = local.filter((r) => r.done);
      for (const r of bought) {
        await shoppingListRepo.remove(r.id, userId);
      }
    },
    { success: "Articles achetés retirés", invalidates: [shoppingListKey] },
  );
}
