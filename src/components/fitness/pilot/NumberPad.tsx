import { useEffect, useState } from "react";
import { Delete } from "lucide-react";
import { Sheet } from "@/components/shared/FormComponents";
import { formatWeight } from "@/lib/fitness/pilot";
import {
  COMMA,
  ERASE,
  readTyped,
  showTyped,
  typedEffort,
  typeKey,
  type PadField,
} from "@/lib/fitness/setKeypad";
import { formatClock, heldSeconds, type Effort, type EffortField } from "@/lib/fitness/timedSets";
import { cn } from "@/lib/utils";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", COMMA, "0", ERASE] as const;

const PADS: Record<PadField, { title: string; unit: string }> = {
  weight: { title: "Quelle charge ?", unit: "kg" },
  reps: { title: "Combien de reps ?", unit: "reps" },
  time: { title: "Combien de temps ?", unit: "min" },
};

/**
 * Le pavé du Pilote : de grosses touches plutôt que le clavier de l'iPhone, qui recouvre la moitié
 * d'un écran plein et le décale. Ce qui est tapé se lit dans `lib/fitness/setKeypad.ts` : une valeur
 * inexploitable n'est jamais transmise.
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
  const typed = readTyped(field, text);
  const shown = (n: number) => (field === "time" ? formatClock(n) : formatWeight(n));

  const submit = () => {
    if (typed !== null) onSubmit(typed);
    else if (text === "") onClose();
  };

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
          {text === "" ? shown(value ?? 0) : showTyped(field, text)}
        </span>
        <span className="ml-1.5 font-sans text-[18px] font-semibold text-muted-foreground">
          {PADS[field].unit}
        </span>
      </p>

      <Keypad
        hasComma={isWeight}
        onPress={(key) => setText((t) => typeKey(t, key, field))}
        onSubmit={submit}
        onClose={onClose}
      />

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

/** Les douze touches. Un vrai clavier marche aussi. */
export function Keypad({
  hasComma,
  onPress,
  onSubmit,
  onClose,
}: {
  hasComma: boolean;
  onPress: (key: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (/^[0-9]$/.test(event.key)) onPress(event.key);
      else if (event.key === "," || event.key === ".") onPress(COMMA);
      else if (event.key === "Backspace") onPress(ERASE);
      else if (event.key === "Enter") onSubmit();
      else if (event.key === "Escape") onClose();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
  return (
    <div className="mt-4 grid grid-cols-3 gap-2">
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          disabled={key === COMMA && !hasComma}
          aria-label={key === ERASE ? "Effacer" : key === COMMA ? "Virgule" : key}
          onClick={() => onPress(key)}
          className="flex h-14 items-center justify-center rounded-2xl bg-white/[0.07] font-card text-[30px] font-bold active:bg-white/15 disabled:opacity-0"
        >
          {key === ERASE ? <Delete aria-hidden className="h-6 w-6" /> : key}
        </button>
      ))}
    </div>
  );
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
