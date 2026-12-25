// Exercices les plus pratiqués — domaine pur, aucun import React/Supabase. Plus large que
// computePRs() : jusqu'à `limit` exercices, pour la Progression RPG.

import { identityKey } from "@/lib/fitness/recentExercises";

interface WorkoutLike {
  exercises?: Array<{ name: string; exercise_reference_id?: string | null }> | null;
}

/** Exercices réalisés au moins deux fois, du plus au moins fréquent, avec leur nom affichable. */
export function computeBroadActivity(
  workouts: WorkoutLike[] | null | undefined,
  limit = 8,
): { broadExercises: string[]; nameByKey: Map<string, string> } {
  const frequency = new Map<string, number>();
  const nameByKey = new Map<string, string>();
  for (const { exercises } of workouts ?? []) {
    for (const ex of exercises ?? []) {
      if (!ex.name.trim()) continue;
      // Même identité que computePRs (id en priorité, filet nom).
      const key = identityKey({ name: ex.name, exercise_reference_id: ex.exercise_reference_id });
      if (!nameByKey.has(key)) nameByKey.set(key, ex.name.trim());
      frequency.set(key, (frequency.get(key) ?? 0) + 1);
    }
  }
  const broadExercises = [...frequency]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key]) => key);
  return { broadExercises, nameByKey };
}
