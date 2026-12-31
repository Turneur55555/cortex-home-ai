// ============================================================
// Domaine pur — dérive la liste "exercices récents" (dédupliqués,
// dernières valeurs connues) depuis un historique de séances. Extrait
// pour être partagé entre le picker en séance active (ActiveWorkoutView)
// et l'éditeur de modèles de séance (TemplateEditorSheet) — même
// logique, deux points d'entrée, zéro duplication.
//
// Phase 3, Étape 4 — bascule lecture par exercise_id (sous-étape 3/3) :
// même principe que useExerciseSetHistory.ts/useSegmentHistory.ts, mais
// adapté à un dédoublonnage (pas un filtrage pour UNE identité cible).
// Chaque exercice porte désormais, quand disponible, son
// `exerciseReferenceId` (colonne `exercises.exercise_reference_id`,
// déjà sélectionnée par `useWorkouts()` via `exercises(*)`). La clé de
// dédoublonnage devient CET id en priorité — deux occurrences du même
// exercice partageant un id sont fusionnées même si leur libellé brut
// diffère légèrement (accents/casse/renommage). Filet de compatibilité :
// si `exerciseReferenceId` est absent (ligne pré-backfill, ne devrait
// plus arriver après l'Étape 3, mais on ne suppose jamais une couverture
// 100% garantie), repli sur l'ancienne clé `normalize(name)` — aucune
// rupture pour les appelants existants (contrat `RecentExercise`
// inchangé, `name`/`lastSets`/`lastReps`/`lastWeight` identiques).
// ============================================================

import { normalize } from "./exerciseCatalog";
import { heaviestSet, performedSets, type ExerciseRowLike } from "./performedSets";
import { describeSeconds, heldSeconds } from "./timedSets";

export type RecentExercise = {
  name: string;
  lastSets: number | null;
  lastReps: number | null;
  lastWeight: number | null;
  /** Le temps tenu, pour un exercice au temps (`timedSets.ts`). */
  lastSeconds?: number;
};

interface WorkoutExerciseLike extends ExerciseRowLike {
  name: string;
  /** `exercises.exercise_reference_id` — additif, absent des anciens
   *  appelants qui ne le sélectionnent pas explicitement (structurellement
   *  compatible, `useWorkouts()` le fournit déjà via `exercises(*)`). */
  exercise_reference_id?: string | null;
}

interface WorkoutLike {
  exercises?: ReadonlyArray<WorkoutExerciseLike> | null;
}

/** Clé d'identité d'une occurrence : priorité à `exercise_reference_id`
 *  (source de vérité), repli sur le nom normalisé si absent. */
/**
 * Clé d'identité d'un exercice : priorité à `exercise_reference_id` (identité
 * métier stable, voir ExerciseResolutionService), repli sur le nom normalisé
 * si l'exercice n'a pas encore de référence résolue (filet de compatibilité).
 * Exportée (Étape 4.5) pour être réutilisée par tout hook de lecture ayant
 * besoin de regrouper/faire correspondre des exercices par identité plutôt
 * que par libellé.
 */
export function identityKey(ex: { name: string; exercise_reference_id?: string | null }): string {
  if (ex.exercise_reference_id) return `id:${ex.exercise_reference_id}`;
  return `name:${normalize(ex.name)}`;
}

/** `workouts` doit déjà être trié le plus récent en premier (comme
 *  `useWorkouts()`) — la dernière fois où l'exercice a été FAIT l'emporte :
 *  prévu et laissé de côté, il garde ses séries d'avant. */
export function computeRecentExercises(
  workouts: ReadonlyArray<WorkoutLike> | undefined,
  limit = 30,
): RecentExercise[] {
  const seen = new Map<string, RecentExercise>();
  for (const ex of (workouts ?? []).flatMap((w) => w.exercises ?? [])) {
    if (!ex.name.trim()) continue;
    const key = identityKey(ex);
    if (seen.get(key)?.lastSets) continue;
    const sets = performedSets(ex);
    const best = heaviestSet(sets);
    const seconds = heldSeconds(best);
    seen.set(key, {
      name: ex.name,
      lastSets: sets.length || null,
      lastReps: best?.reps ?? null,
      lastWeight: best?.weight ?? null,
      ...(seconds !== null && { lastSeconds: seconds }),
    });
  }
  return Array.from(seen.values()).slice(0, limit);
}

/** La dernière fois, en une ligne : « 3×10 · 22,5 kg », « 3×1 min · 24 kg » ; vide si rien n'est noté. */
export function describeRecent(recent: RecentExercise): string {
  const { lastSets, lastReps, lastSeconds, lastWeight } = recent;
  const effort = lastSeconds ? describeSeconds(lastSeconds) : lastReps;
  return [
    lastSets && effort ? `${lastSets}×${effort}` : null,
    lastWeight ? `${lastWeight.toLocaleString("fr-FR")} kg` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
