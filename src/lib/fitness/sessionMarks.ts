/**
 * LES MARQUES À BATTRE D'UNE SÉANCE : LA RÈGLE, EN PUR.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro IndexedDB, zéro couleur).
 *
 * ── Le constat (production, 26/12/2026) ──
 * 16 séances de suite à 70 kg × 10 au tirage vertical. Le Pilote le dit série par série, mais la
 * séance est souvent enregistrée après coup : l'objectif arrivait trop tard, ou jamais.
 *
 * ── La règle ──
 * - une marque ne concerne qu'un exercice BLOQUÉ : la même meilleure série depuis au moins trois
 *   séances. Ce qui progresse déjà n'a pas besoin d'une consigne ;
 * - le plus petit pas : une répétition de plus, à la même charge, sur UNE série. Jamais une charge
 *   plus lourde : c'est au joueur de la décider ;
 * - un exercice au temps n'en a pas : la question posée parle de répétitions ;
 * - trois marques au plus. D'abord les exercices chargés, dans l'ordre de la séance (les gros
 *   mouvements ouvrent la séance) ; le poids du corps complète s'il reste de la place ;
 * - une marque n'est jamais préremplie : les séries préparées restent celles de la dernière fois,
 *   et le joueur dit s'il l'a passée. Sinon l'app inventerait un record.
 */

import type { PerformedSet } from "@/lib/fitness/performedSets";
import { PLATEAU_SHOWN, plateau } from "@/lib/fitness/pilot";
import { bestSet, nextTarget } from "@/lib/fitness/rpg/playerCard";
import { pastPerformances, type ExerciseHistory } from "@/lib/fitness/startingSets";
import { heldSeconds } from "@/lib/fitness/timedSets";

/** Au-delà, ce n'est plus une consigne, c'est une liste. */
const MAX_MARKS = 3;

interface PlannedExercise {
  key: string;
  name: string;
  exerciseReferenceId?: string | null;
  sets: readonly PerformedSet[];
}

export interface SessionMark {
  key: string;
  name: string;
  /** La série à pousser (position dans `sets`). */
  setIndex: number;
  /** `null` ou 0 : au poids du corps. */
  weight: number | null;
  fromReps: number;
  toReps: number;
  /** Séances d'affilée avec la même meilleure série. */
  streak: number;
}

function markOf(exercise: PlannedExercise, history: ExerciseHistory): SessionMark | null {
  const past = pastPerformances(history, {
    name: exercise.name,
    exercise_reference_id: exercise.exerciseReferenceId,
  }).filter(({ sets }) => sets.some((set) => set.weight !== null));
  const streak = plateau(past);
  if (streak < PLATEAU_SHOWN) return null;
  const last = bestSet(past[0].sets, { requireCompleted: false });
  if (!last || heldSeconds(last) !== null) return null;
  // La série prévue doit être celle qui stagne : un modèle réglé plus haut est déjà un objectif.
  const setIndex = exercise.sets.findIndex(
    (set) => set.reps === last.reps && (set.weight ?? 0) === (last.weight ?? 0),
  );
  const planned = bestSet(exercise.sets, { requireCompleted: false });
  if (setIndex < 0 || !planned || planned.points > last.points) return null;
  return {
    key: exercise.key,
    name: exercise.name,
    setIndex,
    weight: last.weight,
    fromReps: last.reps,
    toReps: nextTarget(last).reps,
    streak,
  };
}

/** Les marques de la séance, dans l'ordre où on les rencontre. */
export function sessionMarks(
  exercises: readonly PlannedExercise[],
  history: ExerciseHistory,
): SessionMark[] {
  const marks = exercises
    .map((exercise) => markOf(exercise, history))
    .filter((mark): mark is SessionMark => mark !== null);
  const loaded = marks.filter((mark) => (mark.weight ?? 0) > 0);
  const bodyweight = marks.filter((mark) => (mark.weight ?? 0) === 0);
  const kept = new Set([...loaded, ...bodyweight].slice(0, MAX_MARKS));
  return marks.filter((mark) => kept.has(mark));
}
