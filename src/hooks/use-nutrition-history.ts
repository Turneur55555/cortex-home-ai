import { useQuery } from "@tanstack/react-query";
import { format, subDays } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { DAY_COMPLETING_MEAL, type DayTotals } from "@/lib/nutrition/dayCompletion";

// Historique nutritionnel agrégé par jour (pour tendances & moyennes).
// Les moyennes ne comptent que les journées COMPLÈTES : voir
// `lib/nutrition/dayCompletion.ts::averageOverCompleteDays`.
type DayNutrition = DayTotals & {
  /** Au moins un aliment saisi au dîner ce jour-là (journée complète d'office). */
  hasDinner: boolean;
};

const ZERO = { calories: 0, proteins: 0, carbs: 0, fats: 0, hasDinner: false };

/**
 * Renvoie une série continue des `days` derniers jours calendaires
 * (jours sans repas = 0), triée par date croissante.
 */
export function useNutritionHistory(days = 30) {
  return useQuery({
    queryKey: ["nutrition_history", days],
    staleTime: 60_000,
    queryFn: async (): Promise<DayNutrition[]> => {
      const from = format(subDays(new Date(), days - 1), "yyyy-MM-dd");
      const { data, error } = await supabase
        .from("nutrition")
        .select("date, meal, calories, proteins, carbs, fats")
        .gte("date", from)
        .order("date", { ascending: true });
      if (error) throw error;

      const map = new Map<string, DayNutrition>();
      for (const row of data) {
        const day = map.get(row.date) ?? { date: row.date, ...ZERO };
        day.calories += row.calories ?? 0;
        day.proteins += row.proteins ?? 0;
        day.carbs += row.carbs ?? 0;
        day.fats += row.fats ?? 0;
        if (row.meal === DAY_COMPLETING_MEAL) day.hasDinner = true;
        map.set(row.date, day);
      }

      return Array.from({ length: days }, (_, i) => {
        const date = format(subDays(new Date(), days - 1 - i), "yyyy-MM-dd");
        return map.get(date) ?? { date, ...ZERO };
      });
    },
  });
}
