import { useEffect, useState } from "react";
import { Delete } from "lucide-react";
import { Sheet } from "@/components/shared/FormComponents";
import { formatWeight } from "@/lib/fitness/pilot";
import { parseSetFieldInput } from "@/lib/fitness/sets";
import {
  formatClock,
  heldFor,
  heldSeconds,
  parseHold,
  type Effort,
  type EffortField,
} from "@/lib/fitness/timedSets";
import { cn } from "@/lib/utils";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "⌫"] as const;
const MAX_LENGTH = 6;

type PadField = "weight" | EffortField;

const typedEffort = (field: EffortField, value: number): Effort =>
  field === "time" ? heldFor(value) : { reps: value };

const PADS: Record<PadField, { title: string; unit: string }> = {
  weight: { title: "Quelle charge ?", unit: "kg" },
  reps: { title: "Combien de reps ?", unit: "reps" },
  time: { title: "Combien de temps ?", unit: "min" },
};

/** « 130 » → « 1:30 » : les chiffres entrent par la droite, comme sur un minuteur. */
const typedClock = (digits: string) => {
  const padded = digits.replace(/^0+/, "").padStart(3, "0");
  return `${padded.slice(0, -2)}:${padded.slice(-2)}`;
};

/**
 * Le pavé du Pilote : de grosses touches plutôt que le clavier de l'iPhone, qui recouvre la moitié
 * d'un écran plein et le décale. La saisie est lue par `parseSetFieldInput` (INVARIANTS §2.4) :
 * une valeur inexploitable n'est jamais transmise.
 *
 * `onField` : l'effort se compte en répétitions ou au temps, et c'est ici qu'on passe de l'un à
 * l'autre. Le premier temps saisi suffit : l'exercice y reste (`lib/fitness/timedSets.ts`).
 */
export function NumberPad({
  field,
  value,
  onField,
  onSubmit,
  onClose,
}: {
  field: PadField;
  value: number | null;
  onField?: (field: EffortField) => void;
  onSubmit: (value: number) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const isWeight = field === "weight";
  const typed = field === "time" ? parseHold(text) : readNumber(field, text);
  const shown = (n: number) => (field === "time" ? formatClock(n) : formatWeight(n));

  const press = (key: string) => {
    if (key === "⌫") setText((t) => t.slice(0, -1));
    else if (key !== "," || (isWeight && !text.includes(",")))
      setText((t) => (t + key).slice(0, field === "time" ? 4 : MAX_LENGTH));
  };
  const submit = () => {
    if (typed !== null) onSubmit(typed);
    else if (text === "") onClose();
  };

  // Un vrai clavier marche aussi.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (/^[0-9]$/.test(event.key)) press(event.key);
      else if (event.key === "," || event.key === ".") press(",");
      else if (event.key === "Backspace") press("⌫");
      else if (event.key === "Enter") submit();
      else if (event.key === "Escape") onClose();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <Sheet title={PADS[field].title} onClose={onClose}>
      {onField && (
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-white/[0.07] p-1">
          {(["reps", "time"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              aria-pressed={field === kind}
              onClick={() => onField(kind)}
              className={cn(
                "h-11 rounded-xl text-[15px] font-semibold",
                field === kind ? "bg-foreground text-background" : "text-muted-foreground",
              )}
            >
              {kind === "reps" ? "Répétitions" : "Temps"}
            </button>
          ))}
        </div>
      )}
      <p
        aria-live="polite"
        className="text-center font-card text-[84px] font-extrabold leading-[0.95] tabular-nums"
      >
        <span className={text === "" ? "text-foreground/25" : undefined}>
          {text === "" ? shown(value ?? 0) : field === "time" ? typedClock(text) : text}
        </span>
        <span className="ml-1.5 font-sans text-[18px] font-semibold text-muted-foreground">
          {PADS[field].unit}
        </span>
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {KEYS.map((key) => (
          <button
            key={key}
            type="button"
            disabled={key === "," && !isWeight}
            aria-label={key === "⌫" ? "Effacer" : key === "," ? "Virgule" : key}
            onClick={() => press(key)}
            className="flex h-14 items-center justify-center rounded-2xl bg-white/[0.07] font-card text-[30px] font-bold active:bg-white/15 disabled:opacity-0"
          >
            {key === "⌫" ? <Delete aria-hidden className="h-6 w-6" /> : key}
          </button>
        ))}
      </div>

      {isWeight && (
        <button
          type="button"
          onClick={() => onSubmit(0)}
          className="mt-2 h-12 w-full rounded-2xl text-[15px] font-semibold text-muted-foreground active:bg-white/5"
        >
          Au poids du corps
        </button>
      )}
      <button
        type="button"
        onClick={submit}
        disabled={text !== "" && typed === null}
        className="mt-2 h-16 w-full rounded-3xl bg-primary-bright font-card text-[28px] font-extrabold text-background active:scale-[0.98] disabled:opacity-40"
      >
        OK
      </button>
    </Sheet>
  );
}

/** Le nombre tapé, ou `null` : illisible, hors bornes, ou zéro répétition. */
function readNumber(field: "weight" | "reps", text: string): number | null {
  const parsed = parseSetFieldInput(field, text);
  if (parsed.kind !== "value") return null;
  return field === "weight" || parsed.value > 0 ? parsed.value : null;
}

/** Le pavé des répétitions ou du temps : l'un s'échange contre l'autre d'un toucher. */
export function EffortPad({
  field,
  effort,
  onField,
  onSubmit,
  onClose,
}: {
  field: EffortField;
  effort: Effort;
  onField: (field: EffortField) => void;
  onSubmit: (effort: Effort) => void;
  onClose: () => void;
}) {
  const seconds = heldSeconds(effort);
  return (
    <NumberPad
      key={field}
      field={field}
      // Une série au temps compte pour une répétition : ce « 1 » n'est pas à proposer.
      value={field === "time" ? seconds : seconds === null ? effort.reps : null}
      onField={onField}
      onSubmit={(value) => onSubmit(typedEffort(field, value))}
      onClose={onClose}
    />
  );
}
