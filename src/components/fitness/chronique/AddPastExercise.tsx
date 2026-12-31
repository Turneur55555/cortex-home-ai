import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { ExercisePickerSheet } from "@/components/fitness/ExercisePickerSheet";
import { SetChips } from "@/components/fitness/chronique/SetChips";
import { SetEditor } from "@/components/fitness/chronique/SetEditor";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON } from "@/components/shared/noteStyles";
import { useTrainingHistory, type TrainingSession } from "@/hooks/use-fitness";
import { useAddPastExercise } from "@/hooks/usePastSession";
import type { PerformedSet } from "@/lib/fitness/performedSets";
import { dayMonth } from "@/lib/fitness/pilot";
import { computeRecentExercises } from "@/lib/fitness/recentExercises";
import { indexExerciseHistory, pastPerformances, startingSets } from "@/lib/fitness/startingSets";
import { cn } from "@/lib/utils";

/**
 * Un exercice oublié dans une séance finie : on le choisit, ses séries de la fois d'avant sont déjà là, et rien
 * ne s'écrit avant « Ajouter à la séance ».
 */
export function AddPastExercise({
  workout,
  onClose,
}: {
  workout: Pick<TrainingSession, "id" | "name" | "date">;
  onClose: () => void;
}) {
  const { data: workouts } = useTrainingHistory();
  const add = useAddPastExercise();
  const recent = useMemo(() => computeRecentExercises(workouts), [workouts]);
  const [name, setName] = useState<string | null>(null);
  const [sets, setSets] = useState<PerformedSet[]>([]);
  const [since, setSince] = useState<string | null>(null);
  /** La série ouverte ; son rang après la dernière en ajoute une. */
  const [edited, setEdited] = useState<number | null>(null);

  const pick = (picked: string) => {
    const before = (workouts ?? []).filter(
      ({ id, date }) => id !== workout.id && date <= workout.date,
    );
    const history = indexExerciseHistory(before);
    const known = startingSets({ exercise: { name: picked }, sessionName: workout.name, history });
    setName(picked);
    setSets(known.length > 0 ? known : [{ reps: null, weight: null }]);
    setSince(pastPerformances(history, { name: picked })[0]?.date ?? null);
    // Jamais fait : il n'y a qu'une série vide, autant l'ouvrir.
    setEdited(known.length > 0 ? null : 0);
  };

  if (name === null) {
    return (
      <ExercisePickerSheet
        recentExercises={recent}
        onSelect={(picked) => pick(picked.name)}
        onClose={onClose}
      />
    );
  }

  const isReady = sets.length > 0 && sets.every(({ reps }) => reps !== null);
  const save = async () => {
    try {
      await add.mutateAsync({ workoutId: workout.id, name, sets });
    } catch {
      return; // La mutation a déjà affiché son erreur.
    }
    onClose();
  };
  return (
    <>
      <DragSheet
        open
        title={name}
        subtitle={
          since
            ? `Comme le ${dayMonth(since)}. Touche une série pour la corriger.`
            : "Touche la série pour la remplir."
        }
        onClose={onClose}
      >
        <SetChips sets={sets} onEdit={setEdited} onAdd={() => setEdited(sets.length)} />
        <button
          type="button"
          onClick={() => void save()}
          disabled={!isReady || add.isPending}
          className={cn(MAIN_BUTTON, "mb-2 mt-5 h-14 w-full gap-2 text-[16px]")}
        >
          {add.isPending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          Ajouter à la séance
        </button>
      </DragSheet>
      {edited !== null && (
        <SetEditor
          title={edited < sets.length ? `Série ${edited + 1} sur ${sets.length}` : "Nouvelle série"}
          exerciseName={name}
          initial={sets[edited] ?? sets[sets.length - 1] ?? { reps: null, weight: null }}
          onSave={(values) => {
            setSets((all) => [...all.slice(0, edited), values, ...all.slice(edited + 1)]);
            setEdited(null);
          }}
          onRemove={
            edited < sets.length && sets.length > 1
              ? () => {
                  setSets((all) => all.filter((_, index) => index !== edited));
                  setEdited(null);
                }
              : undefined
          }
          onClose={() => setEdited(null)}
        />
      )}
    </>
  );
}
