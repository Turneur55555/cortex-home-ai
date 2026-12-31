import { useMemo } from "react";
import { computeRecovery, type MuscleRecovery } from "@/lib/fitness/recovery";
import type { MuscleId } from "@/lib/fitness/muscleMapping";
import { muscleZonesOfMetadata } from "@/lib/fitness/courses";
import { performedSets, type ExerciseRowLike } from "@/lib/fitness/performedSets";

type WorkoutInput = {
  date: string;
  metadata?: unknown;
  exercises?: Array<ExerciseRowLike & { name: string; muscle_groups?: string[] | null }> | null;
};

export function useRecoveryMap(
  workouts: WorkoutInput[] | null | undefined,
): Map<MuscleId, MuscleRecovery> {
  return useMemo(() => {
    if (!workouts) return new Map<MuscleId, MuscleRecovery>();
    return computeRecovery(
      workouts.map((w) => ({
        date: w.date,
        // Un exercice prévu et laissé de côté n'a fatigué personne.
        exercises: (w.exercises ?? [])
          .filter((ex) => performedSets(ex).length > 0)
          .map((ex) => ({ name: ex.name, muscle_groups: ex.muscle_groups ?? null })),
        muscleZones: muscleZonesOfMetadata(w.metadata),
      })),
    );
  }, [workouts]);
}
