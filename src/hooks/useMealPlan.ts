import { useQuery } from "@tanstack/react-query";
import type { Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { useUserMutation } from "@/hooks/useUserMutation";
import { useAuth } from "@/hooks/use-auth";
import { createOfflineRepository } from "@/lib/offline/repository";
import { OFFLINE_FIRST_QUERY_OPTIONS } from "@/lib/offline/offlineQuery";

/** Planning de repas — offline-first (cf. src/lib/offline/). */

type MealPlanRow = Tables<"meal_plans">;

interface MealPlanEntry extends MealPlanRow {
  /** Recette liée, lue dans le store local ; `null` si elle n'y est pas encore. */
  recipe: Pick<Tables<"recipes">, "id" | "name" | "servings"> | null;
}

const mealPlansRepo = createOfflineRepository("meal_plans");
const recipesRepo = createOfflineRepository("recipes");

/** Repas planifiés entre deux dates incluses, triés par date puis ordre. */
export async function listMealPlans(
  userId: string,
  startDate: string,
  endDate: string,
): Promise<MealPlanRow[]> {
  await mealPlansRepo.refresh(userId, () =>
    supabase
      .from("meal_plans")
      .select("*")
      .eq("user_id", userId)
      .gte("date", startDate)
      .lte("date", endDate),
  );
  return (await mealPlansRepo.list(userId))
    .filter((entry) => entry.date >= startDate && entry.date <= endDate)
    .sort((a, b) => a.date.localeCompare(b.date) || a.sort_order - b.sort_order);
}

export function useMealPlan(startDate: string, endDate: string) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  return useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: ["meal_plans", startDate, endDate, userId],
    enabled: !!userId,
    queryFn: async (): Promise<MealPlanEntry[]> => {
      if (!userId) return [];
      const entries = await listMealPlans(userId, startDate, endDate);
      return Promise.all(
        entries.map(async (entry) => ({
          ...entry,
          recipe: (entry.recipe_id && (await recipesRepo.get(entry.recipe_id))) || null,
        })),
      );
    },
  });
}

export function useAddMealPlanEntry() {
  return useUserMutation(
    async (
      userId,
      input: { date: string; meal: string; recipe_id: string | null; servings: number },
    ) => {
      await mealPlansRepo.create(userId, { ...input, custom_name: null, sort_order: 0 });
    },
    { invalidates: [["meal_plans"]] },
  );
}

export function useDeleteMealPlanEntry() {
  return useUserMutation(
    async (userId, id: string) => {
      await mealPlansRepo.remove(id, userId);
    },
    { invalidates: [["meal_plans"]] },
  );
}
