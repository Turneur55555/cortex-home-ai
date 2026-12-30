import { useMemo } from "react";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useNutritionPeriod } from "@/hooks/useNutritionData";
import { useClosedNutritionDates } from "@/hooks/useNutritionDayClosures";
import { useNutritionHabitsHistory } from "@/hooks/useNutritionHabits";
import { buildMealMonth, monthStart } from "@/lib/nutrition/mealMonth";
import { buildPlate } from "@/lib/nutrition/plate";

/**
 * Les trente derniers jours de repas. Ce que l'app a déjà lu pour les habitudes s'affiche tout de suite ; le journal
 * détaillé le remplace, avec ce qui vient d'être noté. `undefined` : rien à montrer pour l'instant.
 * `live: false` : un rappel sur une autre page se contente des habitudes, sans lecture de plus.
 */
export function useMealMonth({ live = true }: { live?: boolean } = {}) {
  const today = useLocalToday();
  const from = monthStart(today);
  const { data: journal } = useNutritionPeriod(from, today, live);
  const { data: habits } = useNutritionHabitsHistory();
  const closedDates = useClosedNutritionDates();
  const rows = useMemo(
    () => journal ?? habits?.filter(({ date }) => date >= from && date <= today),
    [journal, habits, from, today],
  );
  return {
    month: useMemo(
      () => rows && buildMealMonth({ rows, closedDates, today }),
      [rows, closedDates, today],
    ),
    plate: useMemo(() => rows && buildPlate(rows), [rows]),
  };
}
