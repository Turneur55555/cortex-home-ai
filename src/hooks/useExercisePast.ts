import { useMemo } from "react";
import { useTrainingHistory } from "@/hooks/use-fitness";
import { useExerciseSetHistory } from "@/hooks/useExerciseSetHistory";
import type { PerformedSet } from "@/lib/fitness/performedSets";
import { indexExerciseHistory, pastPerformances } from "@/lib/fitness/startingSets";

/** Une séance où l'exercice a été fait. */
export interface ExerciseSession {
  workoutId: string;
  date: string;
  sets: PerformedSet[];
}

/**
 * Toutes les séances d'un exercice, de la plus ancienne à la plus récente. L'appareil répond tout de suite, sans
 * réseau, avec la même règle que la séance (`pastPerformances`) ; le serveur ajoute ensuite les plus vieilles.
 */
export function useExercisePast(exerciseName: string): {
  sessions: ExerciseSession[];
  isLoading: boolean;
} {
  const { data: workouts } = useTrainingHistory();
  const { data: older, isLoading } = useExerciseSetHistory(exerciseName);
  const known = useMemo(() => {
    const history = indexExerciseHistory(workouts ?? []);
    const byName = pastPerformances(history, { name: exerciseName });
    // Sous un autre libellé, c'est encore le même exercice : sa référence le dit.
    const reference = byName.find((past) => past.exerciseReferenceId)?.exerciseReferenceId;
    return pastPerformances(history, { name: exerciseName, exercise_reference_id: reference });
  }, [workouts, exerciseName]);
  const sessions = useMemo(() => {
    const byWorkout = new Map<string, ExerciseSession>();
    for (const { workoutId, date, sets } of [...(older ?? []), ...known])
      byWorkout.set(workoutId, { workoutId, date, sets });
    return [...byWorkout.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [older, known]);
  return { sessions, isLoading: isLoading && sessions.length === 0 };
}
