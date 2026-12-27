import { useMemo } from "react";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useNutritionRange } from "@/hooks/useNutritionData";
import { useClosedNutritionDates } from "@/hooks/useNutritionDayClosures";
import { addDaysYMD } from "@/lib/dates";
import { buildMealJournal, journalStart } from "@/lib/nutrition/mealJournal";

/** Les huit dernières semaines de repas notés, depuis `since` au plus tôt. */
export function useMealJournal(since: string | null) {
  const today = useLocalToday();
  const { data: rows, isLoading } = useNutritionRange(journalStart(today), addDaysYMD(today, -1));
  const closedDates = useClosedNutritionDates();
  const journal = useMemo(
    () => rows && buildMealJournal({ rows, closedDates, since, today }),
    [rows, closedDates, since, today],
  );
  // Illisible : en erreur, ou en pause hors connexion.
  return { journal, isLoading, failed: rows === undefined && !isLoading };
}
