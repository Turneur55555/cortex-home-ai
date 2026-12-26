/**
 * LES CHARGES DE DÉPART : LA RÈGLE, EN PUR.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro IndexedDB, zéro couleur).
 *
 * ── Le constat (production, 25/12/2026) ──
 * « Démarrer » préparait les séries avec les valeurs FIGÉES du modèle. 13 exercices du planning
 * sur 33 étaient périmés : 75 kg au tirage horizontal au lieu de 80, une série au lieu de trois
 * sur toute la séance Épaule. L'app affichait ensuite une « régression » sur son propre chiffre,
 * et les séances des 7 et 14/12 ont enregistré une baisse qui n'a jamais eu lieu.
 *
 * ── La règle : la plus récente des deux vérités gagne ──
 * - CHARGE et RÉPÉTITIONS : la dernière séance terminée qui contient l'exercice, quel que soit
 *   son nom (le tirage du lundi sert au jeudi) ;
 * - NOMBRE DE SÉRIES : la dernière séance DU MÊME NOM qui contient l'exercice (trois séries le
 *   lundi, deux le jeudi) ;
 * - un modèle enregistré APRÈS cette séance parle à sa place : le joueur vient de le régler, dans
 *   un éditeur qui montre ces mêmes valeurs à jour (`livingTemplateExercise`) ;
 * - sans historique, les valeurs du modèle, telles quelles. Rien n'est inventé : une charge
 *   inconnue reste `null`.
 *
 * Rien n'est tiré vers le haut : une baisse faite la dernière fois est la nouvelle référence.
 *
 * ── Une charge pas notée n'est pas une charge nulle ──
 * Tractions et dips s'enregistrent sans charge : c'est le poids du corps. Les curls de poignet des
 * 23 et 24/12 aussi, alors qu'ils se font à 10 kg depuis le 7 : là, la charge n'a pas été notée.
 * Ce qui tranche, c'est l'historique : un exercice jamais chargé est au poids du corps, un
 * exercice déjà chargé reprend sa dernière charge connue.
 */

import {
  performedSets,
  type PerformedSet,
  type SourceExercise,
  type SourceWorkout,
} from "@/lib/fitness/doneSession";
import { normalize } from "@/lib/fitness/exerciseCatalog";
import { effortOf, heldSeconds, type Effort } from "@/lib/fitness/timedSets";
import { isCountedWorkout } from "@/lib/fitness/weeklyPlan";

/** Une série à faire. `weight: 0` = au poids du corps, `null` = charge inconnue. */
type StartingSet = PerformedSet;

interface ExerciseIdentity {
  name: string;
  exercise_reference_id?: string | null;
}

/** L'exercice d'un modèle (`workout_template_exercises` s'y range tel quel). */
export interface TemplateExerciseLike extends ExerciseIdentity {
  default_sets: number | null;
  default_reps: number | null;
  default_weight: number | null;
  /** Rempli : l'exercice se fait au temps (`timedSets.ts`). */
  default_duration_seconds?: number | null;
  /** L'éditeur recrée les lignes à chaque enregistrement : c'est la date du dernier réglage. */
  created_at?: string | null;
}

/** Une séance où l'exercice a été fait, et ce qui y a été fait (`weight: null` = pas notée). */
export interface PastPerformance {
  workoutId: string;
  sessionName: string;
  date: string;
  createdAt: string | null;
  exerciseReferenceId: string | null;
  sets: PerformedSet[];
}

/** Pour chaque exercice, ses séances de la plus récente à la plus ancienne. */
export type ExerciseHistory = ReadonlyMap<string, readonly PastPerformance[]>;

const sessionKey = (name: string) => name.trim().toLocaleLowerCase("fr-FR");

/**
 * Un exercice se retrouve par sa référence, ou par son nom : une ligne de modèle ancienne n'a pas
 * de référence, l'historique en a une. Les deux clés mènent à la même liste.
 */
function identityKeys(exercise: ExerciseIdentity): string[] {
  const keys = [`name:${normalize(exercise.name)}`];
  if (exercise.exercise_reference_id) keys.unshift(`id:${exercise.exercise_reference_id}`);
  return keys;
}

const timestamp = (value: string | null | undefined): number => {
  const ms = value ? Date.parse(value) : Number.NaN;
  return Number.isNaN(ms) ? 0 : ms;
};

function newestFirst(a: PastPerformance, b: PastPerformance): number {
  if (a.date !== b.date) return b.date.localeCompare(a.date);
  return timestamp(b.createdAt) - timestamp(a.createdAt);
}

/** Range l'historique par exercice, une fois pour toutes les questions posées ensuite. */
export function indexExerciseHistory(workouts: readonly SourceWorkout[]): ExerciseHistory {
  const history = new Map<string, PastPerformance[]>();
  for (const workout of workouts) {
    if (!isCountedWorkout(workout)) continue;
    // Un exercice saisi en deux lignes dans la même séance compte pour une seule fois.
    const byKey = new Map<string, PastPerformance>();
    const ordered = [...(workout.exercises ?? [])].sort(
      (a: SourceExercise, b: SourceExercise) => (a.position ?? 0) - (b.position ?? 0),
    );
    for (const exercise of ordered) {
      const name = (exercise.name ?? "").trim();
      const sets = name === "" ? [] : performedSets(exercise, null);
      if (sets.length === 0) continue;
      const keys = identityKeys({ name, exercise_reference_id: exercise.exercise_reference_id });
      const known = keys.map((key) => byKey.get(key)).find((entry) => entry !== undefined);
      if (known) {
        known.sets.push(...sets);
        for (const key of keys) byKey.set(key, known);
        continue;
      }
      const performance: PastPerformance = {
        workoutId: workout.id,
        sessionName: workout.name,
        date: workout.date,
        createdAt: workout.created_at ?? null,
        exerciseReferenceId: exercise.exercise_reference_id ?? null,
        sets: [...sets],
      };
      for (const key of keys) byKey.set(key, performance);
    }
    for (const [key, performance] of byKey) {
      const list = history.get(key);
      if (list) list.push(performance);
      else history.set(key, [performance]);
    }
  }
  for (const list of history.values()) list.sort(newestFirst);
  return history;
}

const isLoaded = (weight: number | null | undefined) => (weight ?? 0) > 0;

/**
 * Les séances d'un exercice, la plus récente d'abord, quelle que soit la clé qui les a rangées.
 * Jamais chargé, ni ici ni dans son modèle : ses séries sans charge sont au poids du corps (0).
 */
export function pastPerformances(
  history: ExerciseHistory,
  exercise: ExerciseIdentity & { default_weight?: number | null },
): readonly PastPerformance[] {
  const byWorkout = new Map(
    identityKeys(exercise)
      .flatMap((key) => history.get(key) ?? [])
      .map((entry) => [entry.workoutId, entry]),
  );
  const past = [...byWorkout.values()].sort(newestFirst);
  if (isLoaded(exercise.default_weight)) return past;
  if (past.some(({ sets }) => sets.some((set) => isLoaded(set.weight)))) return past;
  return past.map((entry) => ({
    ...entry,
    sets: entry.sets.map((set) => ({ ...set, weight: set.weight ?? 0 })),
  }));
}

/** La charge la plus récente réellement notée, pour cette série de préférence. */
export function lastKnownLoad(past: readonly PastPerformance[], index: number): number | null {
  for (const { sets } of past) {
    const known = sets.filter((set) => set.weight !== null);
    if (known.length === 0) continue;
    return sets[Math.min(index, sets.length - 1)].weight ?? known[0].weight;
  }
  return null;
}

const NO_EFFORT: Effort = { reps: null };

/** Les répétitions, ou le temps, réglés dans le modèle ; `null` s'il n'en dit rien. */
function templateEffort(template: TemplateExerciseLike | null | undefined): Effort | null {
  if (template?.default_reps == null) return null;
  return effortOf({
    reps: template.default_reps,
    duration_seconds: template.default_duration_seconds,
  });
}

/** Au-delà, ce n'est plus un nombre de séries mais une saisie aberrante. */
const MAX_STARTING_SETS = 20;

/**
 * Les séries préparées quand cet exercice entre dans une séance nommée `sessionName`. Sans modèle
 * (exercice ajouté en cours de séance), seul l'historique parle ; sans rien du tout, `[]`.
 */
export function startingSets(input: {
  exercise: ExerciseIdentity;
  template?: TemplateExerciseLike | null;
  sessionName: string;
  history: ExerciseHistory;
}): StartingSet[] {
  const { exercise, template, sessionName, history } = input;
  const past = pastPerformances(history, { ...exercise, ...template });
  const latest = past[0] ?? null;
  const wanted = sessionKey(sessionName);
  const sameSession = past.find((p) => sessionKey(p.sessionName) === wanted) ?? null;

  const setLater = (performance: PastPerformance | null) =>
    template != null &&
    (performance === null || timestamp(template.created_at) > timestamp(performance.createdAt));

  // Combien de séries.
  const planned = template?.default_sets ?? null;
  const count =
    (setLater(sameSession) ? planned : null) ??
    (sameSession ?? (planned === null ? latest : null))?.sets.length ??
    planned ??
    (template ? 1 : 0);
  const length = Math.min(MAX_STARTING_SETS, Math.max(0, Math.round(count)));

  // Quelle charge, combien de répétitions. Une série de plus que la dernière fois reprend la dernière.
  const templateDecides = setLater(latest);
  return Array.from({ length }, (_, index): StartingSet => {
    const last = latest?.sets[Math.min(index, latest.sets.length - 1)] ?? null;
    const load = lastKnownLoad(past, index);
    return templateDecides
      ? {
          ...(templateEffort(template) ?? effortOf(last ?? NO_EFFORT)),
          weight: template?.default_weight ?? load,
        }
      : {
          ...effortOf(last ?? NO_EFFORT),
          weight: last?.weight ?? load ?? template?.default_weight ?? null,
        };
  });
}

/** La série de référence d'un exercice : la plus lourde, puis la plus longue (répétitions ou temps). */
function heaviestSet(sets: readonly StartingSet[]): StartingSet | null {
  const length = (set: StartingSet) => heldSeconds(set) ?? set.reps ?? 0;
  return sets.reduce<StartingSet | null>((best, set) => {
    if (best === null) return set;
    const delta = (set.weight ?? 0) - (best.weight ?? 0);
    return delta > 0 || (delta === 0 && length(set) > length(best)) ? set : best;
  }, null);
}

export type LivingTemplateExercise<E extends TemplateExerciseLike> = E & {
  /** Exactement les séries que « Commencer » prépare. */
  planned_sets: StartingSet[];
};

/**
 * L'exercice d'un modèle tel qu'il se ferait AUJOURD'HUI. Les `default_*` suivent : la liste, le
 * planning, l'objectif et l'éditeur montrent donc ce qui démarrera vraiment, et un modèle
 * réenregistré n'écrase plus une charge à jour avec une valeur vieille de plusieurs semaines.
 * Son identité aussi, quand l'historique la connaît : démarrer ne la redemande pas au serveur.
 */
export function livingTemplateExercise<E extends TemplateExerciseLike>(
  exercise: E,
  sessionName: string,
  history: ExerciseHistory,
): LivingTemplateExercise<E> {
  const planned = startingSets({ exercise, template: exercise, sessionName, history });
  const reference = heaviestSet(planned);
  const known = pastPerformances(history, exercise).find((past) => past.exerciseReferenceId);
  return {
    ...exercise,
    exercise_reference_id: exercise.exercise_reference_id ?? known?.exerciseReferenceId ?? null,
    planned_sets: planned,
    default_sets: planned.length > 0 ? planned.length : exercise.default_sets,
    default_reps: reference?.reps ?? exercise.default_reps,
    default_weight: reference?.weight ?? exercise.default_weight,
    default_duration_seconds: reference
      ? heldSeconds(reference)
      : (exercise.default_duration_seconds ?? null),
  };
}
