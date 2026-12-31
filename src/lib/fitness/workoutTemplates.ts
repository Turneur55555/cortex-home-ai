// ============================================================
// Logique pure des modèles de séance — zéro React. Sans lien avec Sensei
// (src/lib/fitness/engines/) : un modèle est une structure réutilisable,
// pas un moteur d'analyse.
// ============================================================

import { heaviestSet, performedSets, type ExerciseRowLike } from "./performedSets";
import { normalize } from "./exerciseCatalog";
import { heldSeconds } from "./timedSets";
import { groupBy } from "@/lib/groupBy";

interface SupersetGroupable {
  supersetWithPrevious: boolean;
}

/** Ligne d'exercice telle qu'issue d'une séance passée (table `exercises`). */
interface PastWorkoutExerciseLike extends ExerciseRowLike {
  name: string;
  notes?: string | null;
}

/** Valeurs par défaut dérivées pour un exercice de modèle. */
export interface TemplateSeedExercise {
  name: string;
  default_sets: number | null;
  default_reps: number | null;
  default_weight: number | null;
  default_duration_seconds?: number | null;
  notes: string | null;
}

/**
 * Les exercices faits dans une séance, prêts pour un nouveau modèle : autant de séries qu'il en a fait, à sa
 * série la plus lourde. De simples valeurs de départ, qui se règlent dans l'éditeur avant d'enregistrer.
 */
export function workoutToTemplateSeed(
  rows: ReadonlyArray<PastWorkoutExerciseLike>,
): TemplateSeedExercise[] {
  const named = rows.filter(({ name }) => name?.trim());
  return [...groupBy(named, ({ name }) => normalize(name)).values()].flatMap((group) => {
    const sets = group.flatMap(performedSets);
    const best = heaviestSet(sets);
    if (!best) return [];
    const seconds = heldSeconds(best);
    return [
      {
        name: group[0].name.trim(),
        default_sets: sets.length,
        default_reps: best.reps,
        default_weight: best.weight,
        ...(seconds !== null && { default_duration_seconds: seconds }),
        notes: group.find(({ notes }) => notes)?.notes ?? null,
      },
    ];
  });
}

/** Assigne un groupe de superset à chaque ligne marquée "superset avec
 *  l'exercice précédent" — deux lignes consécutives ainsi liées partagent
 *  le même groupe ; le reste garde `null` (pas de superset). */
export function computeSupersetGroups(
  rows: ReadonlyArray<SupersetGroupable>,
): Array<number | null> {
  const groups: Array<number | null> = new Array(rows.length).fill(null);
  let nextGroup = 1;
  for (let i = 1; i < rows.length; i += 1) {
    if (!rows[i].supersetWithPrevious) continue;
    if (groups[i - 1] == null) {
      groups[i - 1] = nextGroup;
      groups[i] = nextGroup;
      nextGroup += 1;
    } else {
      groups[i] = groups[i - 1];
    }
  }
  return groups;
}
