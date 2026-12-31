/**
 * Force / volume primitives (domaine pur, zéro React).
 */

import { performedSets, type ExerciseRowLike } from "./performedSets";

export { estimate1RM } from "../../../supabase/functions/_shared/rankEngine.ts";

/** Les kilos soulevés d'une liste d'exercices : ses séries faites, charge × répétitions. */
export const workoutTonnage = (exercises: readonly ExerciseRowLike[]): number =>
  exercises
    .flatMap(performedSets)
    .reduce((kg, { reps, weight }) => kg + (reps ?? 0) * (weight ?? 0), 0);

/**
 * Formate un tonnage en kg ou tonnes selon la magnitude — virgule décimale française (« 6,3 t »),
 * comme tout le reste de l'app : l'ancien « 6.3 t » détonnait dans une interface en français.
 */
export function formatTonnage(kg: number): string {
  if (kg >= 1000) {
    const tonnes = (kg / 1000).toLocaleString("fr-FR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return `${tonnes} t`;
  }
  return `${Math.round(kg)} kg`;
}

/** Le tonnage en grand chiffre : « 22 t », « 5,1 t », « 640 kg ». Une décimale nulle ne dit rien. */
export function shortTonnage(kg: number): string {
  if (kg < 1000) return `${Math.round(kg)} kg`;
  const digits = kg >= 10_000 ? 0 : 1;
  return `${(kg / 1000).toLocaleString("fr-FR", { maximumFractionDigits: digits })} t`;
}
