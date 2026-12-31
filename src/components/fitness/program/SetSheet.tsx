import { useState } from "react";
import { EffortPad, NumberPad } from "@/components/fitness/pilot/NumberPad";
import { SetDials, type SetField } from "@/components/fitness/pilot/SetDials";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import type { ActiveSet } from "@/hooks/use-fitness";
import type { PerformedSet } from "@/lib/fitness/performedSets";
import { describeSet, formatWeight } from "@/lib/fitness/pilot";
import { estimate1RM } from "@/lib/fitness/strength";
import { effortField, effortOf, heldSeconds, isTimedSet } from "@/lib/fitness/timedSets";
import { cn } from "@/lib/utils";

/**
 * Les chiffres d'une série. Rien ne s'écrit avant un bouton, et le pavé refuse ce qui n'est pas un nombre
 * (INVARIANTS §2.4).
 */
export function SetSheet({
  number,
  exerciseName,
  set,
  initial,
  last,
  onValidate,
  onSave,
  onUndo,
  onRemove,
  onClose,
}: {
  number: number;
  exerciseName: string;
  set: ActiveSet;
  /** Les chiffres proposés, avant correction. */
  initial: PerformedSet;
  /** La même série, la dernière fois. */
  last: PerformedSet | null;
  onValidate: (values: PerformedSet) => void;
  onSave: (values: PerformedSet) => void;
  /** Elle n'est pas faite, en fin de compte. */
  onUndo: (values: PerformedSet) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<PerformedSet>(() => ({
    ...effortOf(initial),
    weight: initial.weight,
  }));
  const [pad, setPad] = useState<SetField | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const timed = isTimedSet(draft, exerciseName);
  const { weight, reps } = draft;

  /** Une série sans chiffre ne se valide pas : le pavé le demande. */
  const complete = (then: (values: PerformedSet) => void) => () => {
    if (reps === null) return setPad(effortField(timed));
    if (weight === null) return setPad("weight");
    then(draft);
  };

  const effort = (values: PerformedSet) => heldSeconds(values) ?? values.reps ?? 0;
  const better = {
    weight: last !== null && (weight ?? 0) > (last.weight ?? 0),
    effort: last !== null && (weight ?? 0) >= (last.weight ?? 0) && effort(draft) > effort(last),
  };
  const seen = last && describeSet(last);
  const oneRep = !timed && weight && reps ? estimate1RM(weight, reps) : null;
  const notes = [
    ...(seen ? [`La dernière fois : ${seen}.`] : []),
    ...(oneRep ? [`Ton max estimé sur une rép : ${formatWeight(Math.round(oneRep))} kg.`] : []),
  ];

  return (
    <>
      <DragSheet open title={`Série ${number}`} subtitle={exerciseName} onClose={onClose}>
        <SetDials
          draft={draft}
          timed={timed}
          isBodyweight={initial.weight === 0}
          better={better}
          onChange={setDraft}
          onEdit={setPad}
        />
        {notes.length > 0 && (
          <div className={cn(SOFT_TEXT, "mt-4 text-center")}>
            {notes.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={complete(set.completed ? onSave : onValidate)}
          className={cn(MAIN_BUTTON, "mt-4 h-14 w-full text-[16px]")}
        >
          {set.completed ? "C'est bon" : "Série faite"}
        </button>
        <div className="mt-2.5 flex gap-2.5 pb-2">
          <button
            type="button"
            onClick={() => (set.completed ? onUndo : onSave)(draft)}
            className={cn(SOFT_BUTTON, "flex-1")}
          >
            {set.completed ? "Pas faite" : "Garder pour plus tard"}
          </button>
          <button
            type="button"
            onClick={() => setIsRemoving(true)}
            className={cn(SOFT_BUTTON, "flex-1 text-destructive")}
          >
            Supprimer
          </button>
        </div>
      </DragSheet>

      {pad === "weight" && (
        <NumberPad
          field="weight"
          value={weight}
          onSubmit={(value) => {
            setDraft({ ...draft, weight: value });
            setPad(null);
          }}
          onClose={() => setPad(null)}
        />
      )}
      {(pad === "reps" || pad === "time") && (
        <EffortPad
          field={pad}
          effort={draft}
          onField={setPad}
          onSubmit={(effort) => {
            setDraft({ weight, ...effort });
            setPad(null);
          }}
          onClose={() => setPad(null)}
        />
      )}
      {isRemoving && (
        <ConfirmDialog
          title={`Supprimer la série ${number} ?`}
          message={`Elle disparaît de « ${exerciseName} » pour cette séance.`}
          confirmLabel="Supprimer"
          onCancel={() => setIsRemoving(false)}
          onConfirm={onRemove}
        />
      )}
    </>
  );
}
