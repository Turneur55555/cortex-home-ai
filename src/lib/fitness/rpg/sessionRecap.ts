// ============================================================
// Les totaux d'une séance (Carte du jour, rapport de la semaine) — PUR, zéro React. Ils additionnent
// les séries faites (`performedSets.ts`), sans autre règle.
// ============================================================

import { performedSets, type ExerciseRowLike } from "@/lib/fitness/performedSets";
import { workoutTonnage } from "@/lib/fitness/strength";

interface SessionRecap {
  totalSets: number;
  /** Le tonnage, en kilos. */
  totalVolumeKg: number;
}

interface SessionExercise extends ExerciseRowLike {
  id: string;
  name: string | null;
}

export const buildSessionRecap = (exercises: readonly SessionExercise[]): SessionRecap => ({
  totalSets: exercises.flatMap(performedSets).length,
  totalVolumeKg: Math.round(workoutTonnage(exercises)),
});
