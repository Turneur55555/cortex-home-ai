import { useRef, useState } from "react";
import {
  useAddExerciseSet,
  useDeleteExerciseSet,
  useUpdateExerciseSet,
  type ActiveExercise,
  type ActiveSet,
} from "@/hooks/use-fitness";
import type { PerformedSet } from "@/lib/fitness/performedSets";
import { setChange, setsInOrder } from "@/lib/fitness/pilot";
import type { PastPerformance } from "@/lib/fitness/startingSets";
import { effortOf } from "@/lib/fitness/timedSets";

/** Les séries d'un exercice de la séance en cours : les valider, les corriger, en ajouter, en enlever. */
export function useExerciseSets(exercise: ActiveExercise, last: PastPerformance | null) {
  const update = useUpdateExerciseSet();
  const add = useAddExerciseSet();
  const remove = useDeleteExerciseSet();
  const sets = setsInOrder(exercise.exercise_sets);
  const nextNumber = (sets[sets.length - 1]?.set_number ?? 0) + 1;

  // Une suite d'écritures à la fois : un double toucher, plus rapide qu'un rendu, n'ajoute pas deux séries.
  const lock = useRef(false);
  const [isBusy, setIsBusy] = useState(false);
  const alone = (work: () => Promise<void>) => async () => {
    if (lock.current) return;
    lock.current = true;
    setIsBusy(true);
    try {
      await work();
    } finally {
      lock.current = false;
      setIsBusy(false);
    }
  };

  return {
    isBusy,
    write: (set: ActiveSet, values: PerformedSet, completed: boolean) =>
      update.mutate({
        id: set.id,
        ...setChange(set, values),
        ...(completed !== set.completed && { completed }),
      }),
    remove: (set: ActiveSet) => remove.mutate(set.id),

    /** Une série de plus : comme la dernière, sinon comme la dernière fois. */
    addOne: alone(async () => {
      const previous = sets[sets.length - 1];
      const known = last?.sets[sets.length] ?? last?.sets[0];
      await add.mutateAsync({
        exerciseId: exercise.id,
        setNumber: nextNumber,
        ...effortOf((previous?.reps == null ? known : previous) ?? { reps: null }),
        weight: previous?.weight ?? known?.weight ?? null,
      });
    }),

    /** Tout remettre comme la dernière fois, séries manquantes comprises. */
    restoreLast: alone(async () => {
      for (const [index, known] of (last?.sets ?? []).entries()) {
        const set = sets[index];
        if (set) update.mutate({ id: set.id, ...setChange(set, known) });
        else
          await add.mutateAsync({
            exerciseId: exercise.id,
            setNumber: nextNumber + index - sets.length,
            ...effortOf(known),
            weight: known.weight,
          });
      }
    }),
  };
}
