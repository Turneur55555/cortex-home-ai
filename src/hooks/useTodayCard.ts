import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useActiveWorkout, useWorkouts } from "@/hooks/use-fitness";
import { useWeekPlanView } from "@/hooks/useWeekPlanView";
import { resolveTodayCard, type TodayCardState } from "@/lib/fitness/todayCard";
import { ISO_DAYS, isoDayOf, type IsoDay } from "@/lib/fitness/weeklyPlan";
import { readLastKnown, writeLastKnown } from "@/lib/lastKnown";

export interface TodayCardView {
  /**
   * L'une des sources n'est pas encore lue depuis le store local. On attend les
   * TROIS : sans les séances, un jour déjà fait s'afficherait une demi-seconde
   * comme « à faire » ; sans la séance en cours, « Démarrer » précéderait
   * « Reprendre ».
   */
  isLoading: boolean;
  /**
   * D'après la dernière ouverture, la carte va s'effacer (séance déjà faite, ou jour de repos) :
   * lui réserver sa place pendant le chargement ferait sauter tout l'écran.
   */
  expectsIdle: boolean;
  state: TodayCardState;
}

/** Ce que la dernière ouverture savait de la journée. Une indication pour l'affichage, jamais une donnée. */
interface DayHint {
  idleOn: string | null;
  restDays: IsoDay[];
}
const DAY_HINT = "today_card";

/**
 * La Carte du jour de l'Accueil : ce que l'app dit au joueur ce matin.
 *
 * Ne contient aucune requête propre et aucune règle : tout vient de hooks
 * offline-first (le plan, les séances, la séance en cours, les modèles), et la
 * règle est `resolveTodayCard` (`lib/fitness/todayCard.ts`, pure et testée).
 * L'écran fonctionne donc hors connexion, en salle.
 */
export function useTodayCard(): TodayCardView {
  const userId = useAuth().user?.id ?? null;
  const plan = useWeekPlanView();
  const activeQuery = useActiveWorkout();
  const workoutsQuery = useWorkouts();

  const active = activeQuery.data ?? null;
  const workouts = workoutsQuery.data;

  const state = useMemo(
    () =>
      resolveTodayCard({
        week: plan.week,
        todayDate: plan.today,
        templatesById: plan.templatesById,
        activeWorkout: active ? { name: active.name, created_at: active.created_at } : null,
        workouts: workouts ?? [],
      }),
    [plan.week, plan.today, plan.templatesById, active, workouts],
  );

  const isLoading = plan.isLoading || activeQuery.isLoading || workoutsQuery.isLoading;
  const [hint] = useState(() => readLastKnown<DayHint>(userId, DAY_HINT)?.data);
  const isIdle = state.kind === "idle";
  useEffect(() => {
    if (!userId || isLoading) return;
    writeLastKnown<DayHint>(userId, DAY_HINT, {
      idleOn: isIdle ? plan.today : null,
      restDays: ISO_DAYS.filter((day) => plan.plan[day]?.kind === "rest"),
    });
  }, [userId, isLoading, isIdle, plan.today, plan.plan]);

  return {
    isLoading,
    expectsIdle:
      hint !== undefined &&
      (hint.idleOn === plan.today || hint.restDays.includes(isoDayOf(plan.today))),
    state,
  };
}
