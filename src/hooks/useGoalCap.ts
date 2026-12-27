import { useMemo } from "react";
import { useBodyMeasurements } from "@/hooks/useBodyTracking";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useCalorieChanges } from "@/hooks/useNutritionGoals";
import type { SanteFacts } from "@/hooks/useSanteFacts";
import { buildCap, type Cap } from "@/lib/fitness/goalCap";
import { roundNeedsKcal } from "@/lib/fitness/tdee";
import { weighIns, type WeighIn } from "@/lib/fitness/weightLog";

interface GoalCap {
  /** `null` sans objectif en cours. */
  cap: Cap | null;
  loading: boolean;
  /** Les pesées ne se lisent pas : ce n'est pas « aucune pesée ». */
  failed: boolean;
  lastWeighIn: WeighIn | null;
  today: string;
}

/** Le prévu de tes calories visées contre le réel de ta balance (`lib/fitness/goalCap.ts`). */
export function useGoalCap({ physicalGoal: goal, energy, calories, loading }: SanteFacts): GoalCap {
  const today = useLocalToday();
  const { data: rows } = useBodyMeasurements();
  const { data: changes, isLoading: changesLoading } = useCalorieChanges();
  const points = useMemo(() => weighIns(rows ?? []), [rows]);
  const needs = energy.tdee.totalKcal;
  return {
    cap: goal
      ? buildCap({
          today,
          goal: goal.goal,
          startDate: goal.startedAt,
          startingWeightKg: goal.startingWeightKg,
          weighIns: points,
          needsKcal: needs === null ? null : roundNeedsKcal(needs),
          targetKcal: calories.goal,
          changes: changes ?? [],
          paceKgPerWeek: goal.trajectory?.weeklyTargetChangeKg ?? null,
        })
      : null,
    // Les besoins dépendent du profil et des séances : avant eux, le prévu bougerait sous les yeux.
    loading: loading.goal || loading.body || loading.profile || loading.workouts || changesLoading,
    // En erreur, ou en pause hors connexion.
    failed: rows === undefined && !loading.body,
    lastWeighIn: points.at(-1) ?? null,
    today,
  };
}
