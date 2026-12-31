import { useQueryClient } from "@tanstack/react-query";
import {
  assertNoActiveWorkout,
  createExerciseSet,
  createExerciseWithSets,
  exerciseReferenceFor,
  exerciseSetsRepo,
  exercisesRepo,
  nextExercisePosition,
  readWorkoutHistory,
  refreshAfterCompletion,
  syncExerciseSummary,
  workoutRecord,
  workoutsRepo,
  type TrainingSession,
} from "@/hooks/use-fitness";
import { useUserMutation } from "@/hooks/useUserMutation";
import { startActiveWorkoutExclusively } from "@/lib/fitness/activeWorkoutStart";
import { doneSetRows, performedSets, type PerformedSet } from "@/lib/fitness/performedSets";
import { forgetSessionClosure } from "@/lib/fitness/sessionClosure";
import { withResume } from "@/lib/fitness/sessionDuration";
import { allocateSetNumber, nextSetNumber } from "@/lib/fitness/setNumberAllocation";
import { summarizeExerciseSetsForHistory } from "@/lib/fitness/sets";
import {
  indexExerciseHistory,
  startingSets,
  type ExerciseHistory,
} from "@/lib/fitness/startingSets";
import { heldSeconds } from "@/lib/fitness/timedSets";

/**
 * REVENIR SUR UNE SÉANCE FINIE : la reprendre, corriger ses séries, lui ajouter un exercice oublié.
 *
 * Tout passe par les repositories, hors connexion comme en ligne. Une séance finie nourrit les records, la
 * semaine et la carte joueur : après chaque geste, tout ce qui en dépend se relit.
 */

type PastExercise = TrainingSession["exercises"][number];

/** Ce qu'une série écrit en base, et rien d'autre. */
const setColumns = (set: PerformedSet) => ({
  reps: set.reps,
  weight: set.weight,
  duration_seconds: heldSeconds(set),
});

/** Écrit les séries d'un exercice qui n'en a aucune, numérotées à partir de 1. */
async function writeSets(
  userId: string,
  exerciseId: string,
  sets: readonly PerformedSet[],
  completed: boolean,
) {
  const rows = [];
  for (const [index, set] of sets.entries()) {
    const place = { exercise_id: exerciseId, set_number: index + 1 };
    rows.push(await createExerciseSet(userId, { ...place, ...setColumns(set), completed }));
  }
  return rows;
}

/**
 * Un exercice tel qu'une séance en cours l'attend : de vraies séries, et rien dans les colonnes résumé. Noté en
 * résumé, il a été fait ; laissé de côté, il retrouve les séries de la dernière fois, à faire.
 */
async function prepareAgain(
  userId: string,
  exercise: PastExercise,
  sessionName: string,
  history: ExerciseHistory,
) {
  if (exercise.exercise_sets.length === 0) {
    const noted = performedSets(exercise);
    const known = startingSets({ exercise, sessionName, history });
    const planned = known.length > 0 ? known : [{ reps: null, weight: null }];
    const isDone = noted.length > 0;
    await writeSets(userId, exercise.id, isDone ? noted : planned, isDone);
  }
  await syncExerciseSummary(userId, exercise, []);
}

/**
 * Reprend une séance terminée trop tôt, là où elle en était : ses séries faites le restent, son chrono repart de
 * ce qu'elle avait duré. La base retire d'elle-même ce que la clôture avait versé
 * (`trg_reverse_xp_on_workout_uncomplete`), et la prochaine clôture le versera.
 *
 * `dependsOnRecords` : si la clôture attend encore dans la file, la reprise part APRÈS elle. À l'envers, la
 * séance se refermerait toute seule en plein entraînement.
 */
export function useReopenWorkout() {
  const qc = useQueryClient();
  return useUserMutation(
    async (userId, workoutId: string) => {
      await startActiveWorkoutExclusively(userId, async () => {
        await assertNoActiveWorkout(userId);
        const workouts = await readWorkoutHistory(userId);
        const workout = workouts.find(({ id }) => id === workoutId);
        if (!workout) throw new Error("Cette séance n'existe plus.");
        const history = indexExerciseHistory(workouts.filter(({ id }) => id !== workoutId));
        for (const exercise of workout.exercises) {
          await prepareAgain(userId, exercise, workout.name, history);
        }
        const resume = { at: new Date(), minutes: workout.duration_minutes };
        await workoutsRepo.update(
          workoutId,
          userId,
          {
            status: "active",
            duration_minutes: null,
            metadata: withResume(workout.metadata, resume),
          },
          { neverMergeIntoPendingCreate: true, dependsOnRecords: [workoutRecord(workoutId)] },
        );
      });
      forgetSessionClosure(workoutId);
    },
    { onSuccess: (_result, _id, userId) => refreshAfterCompletion(qc, userId) },
  );
}

export interface PastSetChange {
  exerciseId: string;
  /** La série visée : sa ligne en base, sinon son rang. Un rang après la dernière en ajoute une. */
  setId: string | null;
  rank: number;
  /** `null` : elle n'a pas été faite, elle s'en va. */
  values: PerformedSet | null;
}

/**
 * Corrige une série d'une séance finie, l'enlève, ou en ajoute une. Un exercice noté en résumé devient d'abord
 * de vraies séries. Sans plus aucune série, l'exercice quitte la séance.
 */
export function useChangePastSet() {
  const qc = useQueryClient();
  return useUserMutation(
    (userId, { exerciseId, setId, rank, values }: PastSetChange) =>
      allocateSetNumber(exerciseId, async () => {
        const [exercises, sets] = await Promise.all([
          exercisesRepo.list(userId),
          exerciseSetsRepo.list(userId),
        ]);
        const exercise = exercises.find(({ id }) => id === exerciseId);
        if (!exercise) throw new Error("Cet exercice n'est plus dans la séance.");
        let rows = sets.filter((set) => set.exercise_id === exerciseId);
        if (rows.length === 0) {
          rows = await writeSets(userId, exerciseId, performedSets(exercise), true);
        }

        const target = setId
          ? rows.find(({ id }) => id === setId)
          : doneSetRows({ exercise_sets: rows })[rank];
        if (values === null) {
          if (target) await exerciseSetsRepo.remove(target.id, userId);
          rows = rows.filter((row) => row !== target);
        } else if (target) {
          const saved = await exerciseSetsRepo.update(target.id, userId, setColumns(values));
          rows = rows.map((row) => (row === target ? saved : row));
        } else {
          const set_number = nextSetNumber({ existing: rows, fallback: 1 });
          const place = { exercise_id: exerciseId, set_number };
          const added = { ...place, ...setColumns(values), completed: true };
          rows = [...rows, await createExerciseSet(userId, added)];
        }

        if (rows.length === 0) await exercisesRepo.remove(exerciseId, userId);
        else await syncExerciseSummary(userId, exercise, rows);
      }),
    { onSuccess: (_result, _change, userId) => refreshAfterCompletion(qc, userId) },
  );
}

/** Ajoute un exercice oublié à une séance finie, avec ses séries, faites. */
export function useAddPastExercise() {
  const qc = useQueryClient();
  return useUserMutation(
    async (userId, input: { workoutId: string; name: string; sets: readonly PerformedSet[] }) => {
      const { workoutId, name } = input;
      const sets = input.sets.map((set) => ({ ...setColumns(set), completed: true }));
      const history = indexExerciseHistory(await readWorkoutHistory(userId));
      await createExerciseWithSets(
        userId,
        {
          workout_id: workoutId,
          name,
          exercise_reference_id: await exerciseReferenceFor(name, history),
          position: await nextExercisePosition(userId, workoutId),
          ...summarizeExerciseSetsForHistory(sets),
        },
        sets,
      );
    },
    {
      success: "Exercice ajouté",
      onSuccess: (_result, _input, userId) => refreshAfterCompletion(qc, userId),
    },
  );
}
