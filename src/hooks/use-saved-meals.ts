import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useUserMutation } from "@/hooks/useUserMutation";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import { OFFLINE_FIRST_QUERY_OPTIONS } from "@/lib/offline/offlineQuery";
import { createOfflineRepository } from "@/lib/offline/repository";
import { fetchAllRows } from "@/lib/supabase/pagedRead";

// Repas enregistrés, offline-first de bout en bout (29/12/2026). Les aliments vivent dans la ligne du
// repas (`saved_meals.items`) : un repas est une seule opération de la file, jamais un repas sans ses
// aliments. La table `saved_meal_items` n'est plus qu'une copie tenue par la base.

export type SavedMealItem = {
  food_id?: string | null;
  name: string;
  calories: number | null;
  proteins: number | null;
  carbs: number | null;
  fats: number | null;
  base_calories?: number | null;
  base_proteins?: number | null;
  base_carbs?: number | null;
  base_fats?: number | null;
  serving_count?: number | null;
  consumed_quantity?: number | null;
  consumed_unit?: string | null;
  consumed_grams_per_unit?: number | null;
};

export type SavedMeal = Omit<Tables<"saved_meals">, "items"> & { items: SavedMealItem[] };

type SavedMealInput = { name: string; meal: string | null; items: SavedMealItem[] };

const savedMealsRepo = createOfflineRepository("saved_meals");

const asJson = (items: SavedMealItem[]) => items as unknown as NonNullable<Json>;

export function useSavedMeals() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: ["saved_meals", userId],
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async (): Promise<SavedMeal[]> => {
      if (!userId) return [];
      await savedMealsRepo.refresh(
        userId,
        async () => ({
          data: await fetchAllRows<Tables<"saved_meals">>(
            () =>
              supabase
                .from("saved_meals")
                .select("*", { count: "exact" })
                .eq("user_id", userId)
                .order("created_at", { ascending: false })
                .order("id"),
            { label: "saved_meals" },
          ),
          error: null,
          // Tous ses repas, total vérifié : un repas supprimé sur un autre appareil disparaît ici aussi.
          complete: true,
        }),
        // Une ligne gardée sur l'appareil avant ce chantier n'a pas ses aliments.
        (meal) => Array.isArray(meal.items),
      );
      return (await savedMealsRepo.list(userId))
        .map((row) => ({
          ...row,
          items: Array.isArray(row.items) ? (row.items as unknown as SavedMealItem[]) : [],
        }))
        .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    },
  });
}

export function useCreateSavedMeal() {
  return useUserMutation(
    async (userId, { name, meal, items }: SavedMealInput) => {
      await savedMealsRepo.create(userId, { name, meal, items: asJson(items), sort_order: 0 });
    },
    { success: "Repas enregistré", invalidates: [["saved_meals"]] },
  );
}

export function useUpdateSavedMeal() {
  return useUserMutation(
    async (userId, { id, name, meal, items }: SavedMealInput & { id: string }) => {
      await savedMealsRepo.update(id, userId, { name, meal, items: asJson(items) });
    },
    { success: "Repas mis à jour", invalidates: [["saved_meals"]] },
  );
}

export function useDuplicateSavedMeal() {
  return useUserMutation(
    async (userId, id: string) => {
      const source = await savedMealsRepo.get(id);
      if (!source) throw new Error("Ce repas n'existe plus.");
      const { name, meal, items } = source;
      await savedMealsRepo.create(userId, {
        name: `${name} (copie)`,
        meal,
        items,
        sort_order: 0,
      });
    },
    { success: "Repas dupliqué", invalidates: [["saved_meals"]] },
  );
}

export function useDeleteSavedMeal() {
  return useUserMutation(
    async (userId, id: string) => {
      await savedMealsRepo.remove(id, userId);
    },
    { success: "Repas supprimé", invalidates: [["saved_meals"]] },
  );
}
