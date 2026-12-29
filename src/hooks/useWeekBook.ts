import { useMemo } from "react";
import { useTrainingHistory, type TrainingSession } from "@/hooks/use-fitness";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useWeeklyPlanRows } from "@/hooks/useWeeklyPlan";
import { buildWeekBook, type WeekBook } from "@/lib/fitness/weekBoard";
import { weekReportTeaser, type WeekReportTeaser } from "@/lib/fitness/weeklyReport";

/**
 * Les sources des semaines : les séances, le plan et la date du jour. Aucune requête propre — tout
 * vient de hooks offline-first, donc les semaines se relisent aussi en salle, sans réseau.
 *
 * Les règles sont dans `lib/fitness/weekBoard.ts` et `weeklyReport.ts` (pures et testées). `isLoading`
 * attend les deux lectures : sans le plan, la semaine s'afficherait une demi-seconde sans ses « 2 sur 4 ».
 */
function useSources() {
  const workouts = useTrainingHistory();
  const plan = useWeeklyPlanRows();
  const today = useLocalToday();
  return {
    isLoading: workouts.isLoading || plan.isLoading,
    workouts: workouts.data,
    planRows: plan.data,
    today,
  };
}

/** Le livre des semaines des Chroniques. */
export function useWeekBook(): { isLoading: boolean; book: WeekBook<TrainingSession> } {
  const { isLoading, workouts, planRows, today } = useSources();
  const book = useMemo(
    () => buildWeekBook({ workouts: workouts ?? [], planRows: planRows ?? [], today }),
    [workouts, planRows, today],
  );
  return { isLoading, book };
}

/** Le bandeau « Ta semaine est prête » de l'Accueil (lundi et mardi), ou `null`. */
export function useWeekReportTeaser(): { isLoading: boolean; teaser: WeekReportTeaser | null } {
  const { isLoading, workouts, planRows, today } = useSources();
  const teaser = useMemo(
    () =>
      weekReportTeaser({ workouts: workouts ?? [], planRows: planRows ?? [], todayDate: today }),
    [workouts, planRows, today],
  );
  return { isLoading, teaser };
}
