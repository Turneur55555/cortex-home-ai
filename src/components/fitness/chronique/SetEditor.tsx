import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Keypad } from "@/components/fitness/pilot/NumberPad";
import type { SetField } from "@/components/fitness/pilot/SetDials";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Sheet } from "@/components/shared/FormComponents";
import type { PerformedSet } from "@/lib/fitness/performedSets";
import { formatWeight } from "@/lib/fitness/pilot";
import { readTyped, showTyped, typedEffort, typeKey } from "@/lib/fitness/setKeypad";
import {
  effortField,
  effortOf,
  formatClock,
  heldSeconds,
  isHeldExercise,
  isTimedSet,
  type EffortField,
} from "@/lib/fitness/timedSets";
import { cn } from "@/lib/utils";

const UNITS: Record<SetField, string> = { weight: "kg", reps: "reps", time: "min" };

/**
 * Une série d'une séance finie : ses deux chiffres et le pavé, au même endroit (choix de Nathan sur maquette,
 * 31/12/2026). Rien ne s'écrit avant « Enregistrer », et ce qui n'est pas un nombre n'y passe pas.
 */
export function SetEditor({
  title,
  exerciseName,
  initial,
  busy = false,
  removal,
  onSave,
  onRemove,
  onClose,
}: {
  title: string;
  exerciseName: string;
  initial: PerformedSet;
  busy?: boolean;
  /** Ce que la suppression emporte, dit avant de la confirmer. */
  removal?: string;
  onSave: (values: PerformedSet) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const timed = isTimedSet(initial, exerciseName);
  const [draft, setDraft] = useState<PerformedSet>(() => ({
    ...effortOf(initial),
    weight: initial.weight,
  }));
  /** L'effort se compte en répétitions, ou au temps. */
  const [counted, setCounted] = useState<EffortField>(effortField(timed));
  // Au poids du corps, ce sont les répétitions qu'on vient corriger.
  const [field, setField] = useState<SetField>((initial.weight ?? 0) > 0 ? "weight" : counted);
  const [text, setText] = useState("");
  const [isRemoving, setIsRemoving] = useState(false);

  const seconds = heldSeconds(draft);
  const shown: Record<SetField, string> = {
    weight: draft.weight === null ? "?" : formatWeight(draft.weight),
    reps: draft.reps === null || seconds !== null ? "?" : String(draft.reps),
    time: seconds === null ? "?" : formatClock(seconds),
  };
  const canSave =
    !busy && shown[counted] !== "?" && (text === "" || readTyped(field, text) !== null);

  const edit = (next: SetField) => {
    setField(next);
    setText("");
    if (next !== "weight") setCounted(next);
  };
  const press = (key: string) => {
    const typed = typeKey(text, key, field);
    setText(typed);
    const value = readTyped(field, typed);
    if (value === null) return;
    setDraft((set) =>
      field === "weight"
        ? { ...set, weight: value }
        : { weight: set.weight, ...typedEffort(field, value) },
    );
  };
  const save = () => {
    if (canSave) onSave(draft);
  };

  return (
    <>
      <Sheet title={title} onClose={onClose}>
        <p className="-mt-3 mb-4 text-[14px] leading-5 text-[#c3c3cf] first-letter:uppercase">
          {exerciseName}
        </p>
        {(timed || isHeldExercise(exerciseName)) && (
          <div className="mb-3 grid grid-cols-2 gap-1 rounded-2xl bg-white/[0.07] p-1">
            {(["reps", "time"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={counted === kind}
                onClick={() => edit(kind)}
                className={cn(
                  "h-11 rounded-xl text-[15px] font-semibold",
                  counted === kind ? "bg-foreground text-background" : "text-muted-foreground",
                )}
              >
                {kind === "reps" ? "Répétitions" : "Temps"}
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          {([counted, "weight"] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={field === key}
              onClick={() => edit(key)}
              className={cn(
                "flex h-[92px] items-baseline justify-center gap-1.5 rounded-3xl pt-3 font-card text-[60px] font-extrabold leading-none",
                field === key ? "bg-primary-bright text-background" : "bg-white/[0.07]",
              )}
            >
              {field === key && text !== "" ? showTyped(key, text) : shown[key]}
              <span className="font-sans text-[16px] font-semibold opacity-70">{UNITS[key]}</span>
            </button>
          ))}
        </div>
        <Keypad hasComma={field === "weight"} onPress={press} onSubmit={save} onClose={onClose} />
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={save}
            disabled={!canSave}
            className="flex h-[60px] flex-1 items-center justify-center rounded-3xl bg-foreground font-card text-[26px] font-extrabold text-background active:scale-[0.98] disabled:opacity-40"
          >
            {busy ? (
              <Loader2 aria-label="Enregistrement" className="h-6 w-6 animate-spin" />
            ) : (
              "Enregistrer"
            )}
          </button>
          {onRemove && (
            <button
              type="button"
              aria-label="Supprimer cette série"
              disabled={busy}
              onClick={() => setIsRemoving(true)}
              className="flex h-[60px] w-[60px] items-center justify-center rounded-3xl bg-white/[0.07] text-destructive active:scale-[0.98]"
            >
              <Trash2 aria-hidden className="h-5 w-5" />
            </button>
          )}
        </div>
      </Sheet>
      {isRemoving && onRemove && (
        <ConfirmDialog
          title="Supprimer cette série ?"
          message={removal ?? "Elle disparaît de la séance."}
          confirmLabel="Supprimer"
          onCancel={() => setIsRemoving(false)}
          onConfirm={() => {
            setIsRemoving(false);
            onRemove();
          }}
        />
      )}
    </>
  );
}
