import { useMemo } from "react";
import { useExerciseSetHistory } from "@/hooks/useExerciseSetHistory";
import { heldSeconds } from "@/lib/fitness/timedSets";
import { computeSessionMetrics } from "../../supabase/functions/_shared/rankEngine.ts";

export interface ExerciseBest {
  weight: number;
  reps: number;
  oneRM: number;
  /** Le plus long temps tenu à cette charge ; 0 pour un exercice en répétitions. */
  seconds: number;
}

/** Les meilleures marques d'un exercice (charge, répétitions ou temps à cette charge, 1RM estimé). */
export function useExerciseBest(exerciseName: string | null | undefined): {
  isLoading: boolean;
  best: ExerciseBest;
  sessionCount: number;
} {
  const { data, isLoading } = useExerciseSetHistory(exerciseName);
  return useMemo(() => {
    const best: ExerciseBest = { weight: 0, reps: 0, oneRM: 0, seconds: 0 };
    for (const session of data ?? []) {
      const m = computeSessionMetrics({ date: session.date, sets: session.sets });
      if (m.topWeight > best.weight) {
        best.weight = m.topWeight;
        best.reps = m.topReps;
      } else if (m.topWeight === best.weight && m.topReps > best.reps) {
        best.reps = m.topReps;
      }
      if (m.best1RM > best.oneRM) best.oneRM = m.best1RM;
    }
    // Une série au temps compte pour une répétition : plus d'une, et ce sont elles, la marque.
    if (best.reps <= 1) {
      for (const set of (data ?? []).flatMap((session) => session.sets)) {
        if ((set.weight ?? 0) !== best.weight) continue;
        best.seconds = Math.max(best.seconds, heldSeconds(set) ?? 0);
      }
    }
    return { isLoading, best, sessionCount: data?.length ?? 0 };
  }, [data, isLoading]);
}
