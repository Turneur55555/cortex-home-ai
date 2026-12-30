import { useMemo } from "react";
import { useWorkouts } from "@/hooks/use-fitness";
import { useBodyMeasurements } from "@/hooks/useBodyTracking";
import type { ExerciseSession } from "@/hooks/useExercisePast";
import { useRecoveryMap } from "@/hooks/useRecoveryMap";
import { useTrainingObjective } from "@/hooks/useTrainingObjective";
import { analyzeExercise, type ExerciseAnalysis } from "@/lib/fitness/analysis";
import { normalize } from "@/lib/fitness/exerciseCatalog";
import { heldSeconds } from "@/lib/fitness/timedSets";

/**
 * Les muscles d'un exercice, ce qu'il développe et l'avis du coach, sans requête de plus : tout vient de ce que l'app a
 * déjà chargé. `isTimed` : il se fait au temps, l'avis raisonne en répétitions et n'a donc rien à en dire.
 */
export function useExerciseAnalysis(
  exerciseName: string,
  past: readonly ExerciseSession[],
): { analysis: ExerciseAnalysis; isTimed: boolean } {
  const { data: workouts } = useWorkouts();
  const recoveryMap = useRecoveryMap(workouts);
  const { data: body } = useBodyMeasurements();
  const { objective } = useTrainingObjective();

  // Un exercice créé par le joueur : l'IA a dit ses muscles le jour où il l'a fait.
  const aiMuscleGroups = useMemo(() => {
    const target = normalize(exerciseName);
    const own = (workouts ?? [])
      .flatMap((workout) => workout.exercises ?? [])
      .find((exercise) => normalize(exercise.name) === target && exercise.muscle_groups?.length);
    return own?.muscle_groups ?? null;
  }, [exerciseName, workouts]);

  return useMemo(() => {
    const sessions = past
      .map(({ date, sets }) => ({ date, sets: sets.filter((set) => heldSeconds(set) === null) }))
      .filter(({ sets }) => sets.length > 0);
    return {
      analysis: analyzeExercise({
        exerciseName,
        sessions,
        aiMuscleGroups,
        recovery: [...recoveryMap.values()],
        profile: { explicitObjective: objective ?? null, body: body ?? [] },
      }),
      isTimed: past.length > 0 && sessions.length === 0,
    };
  }, [exerciseName, past, aiMuscleGroups, recoveryMap, objective, body]);
}
