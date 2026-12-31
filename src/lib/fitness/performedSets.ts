/**
 * LES SÉRIES FAITES D'UN EXERCICE : LA SEULE FAÇON DE LES LIRE.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro couleur).
 *
 * ── Le constat (production, 31/12/2026) ──
 * La même séance comptait 23, 17, 12 ou 3 séries selon l'écran : chacun relisait la ligne à sa façon.
 *
 * ── La règle ──
 * - l'exercice a des séries (`exercise_sets`) : celles qui ne sont pas décochées et qui portent un effort,
 *   des répétitions ou un temps ;
 * - il n'en a aucune, mais sa ligne est notée en résumé (avant le 16/06/2026, ou par les anciens
 *   formulaires) : `sets` séries de `reps` à `weight`, une seule quand leur nombre manque ;
 * - il n'a ni l'un ni l'autre : il était prévu, il n'a pas été fait. Il ne compte nulle part.
 *
 * L'ancienne convention « sans charge, `sets` porte les répétitions et `reps` la charge » n'existe plus : les
 * 29 lignes sans charge de la base se lisent à l'endroit, et à l'envers elles inventaient un record à 8 kg.
 */

import { heldFor, heldSeconds, type Effort } from "@/lib/fitness/timedSets";

/** Une série faite. `weight: 0` = au poids du corps, `null` = charge pas notée. */
export interface PerformedSet extends Effort {
  weight: number | null;
}

/** Une ligne `exercise_sets`. Une colonne `numeric` peut arriver en texte. */
export interface SetRow {
  set_number?: number | null;
  reps?: number | string | null;
  weight?: number | string | null;
  duration_seconds?: number | null;
  completed?: boolean | null;
}

/** Une ligne `exercises`, avec ses séries quand elle en a. */
export interface ExerciseRowLike {
  sets?: number | null;
  reps?: number | null;
  weight?: number | null;
  exercise_sets?: readonly SetRow[] | null;
}

const toNumber = (value: number | string | null | undefined): number | null => {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

function isDone(set: SetRow): boolean {
  if (set.completed === false) return false;
  const hasEffort = heldSeconds(set) !== null || (toNumber(set.reps) ?? 0) > 0;
  return hasEffort && (toNumber(set.weight) ?? 0) >= 0;
}

/** Les lignes `exercise_sets` qui comptent, dans l'ordre. */
export function doneSetRows<S extends SetRow>(exercise: {
  exercise_sets?: readonly S[] | null;
}): S[] {
  return (exercise.exercise_sets ?? [])
    .filter(isDone)
    .sort((a, b) => (a.set_number ?? 0) - (b.set_number ?? 0));
}

/** Les séries faites, dans l'ordre ; `[]` quand l'exercice n'a pas été fait. */
export function performedSets(exercise: ExerciseRowLike): PerformedSet[] {
  if (exercise.exercise_sets?.length) {
    return doneSetRows(exercise).map((set) => {
      const seconds = heldSeconds(set);
      return {
        ...(seconds === null ? { reps: toNumber(set.reps) } : heldFor(seconds)),
        weight: toNumber(set.weight),
      };
    });
  }
  const [count, reps, weight] = [exercise.sets, exercise.reps, exercise.weight].map(toNumber);
  if (count === null && reps === null && weight === null) return [];
  return Array.from({ length: Math.max(1, count ?? 1) }, () => ({ reps, weight }));
}

/** La série de référence : la plus lourde, puis la plus longue (répétitions ou temps). */
export function heaviestSet(sets: readonly PerformedSet[]): PerformedSet | null {
  const length = (set: PerformedSet) => heldSeconds(set) ?? set.reps ?? 0;
  return sets.reduce<PerformedSet | null>((best, set) => {
    if (best === null) return set;
    const delta = (set.weight ?? 0) - (best.weight ?? 0);
    return delta > 0 || (delta === 0 && length(set) > length(best)) ? set : best;
  }, null);
}
