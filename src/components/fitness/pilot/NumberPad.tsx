import { useEffect, useState } from "react";
import { Delete } from "lucide-react";
import { Sheet } from "@/components/shared/FormComponents";
import { formatWeight } from "@/lib/fitness/pilot";
import { parseSetFieldInput } from "@/lib/fitness/sets";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "⌫"] as const;
const MAX_LENGTH = 6;

/**
 * Le pavé du Pilote : de grosses touches plutôt que le clavier de l'iPhone, qui recouvre la moitié
 * d'un écran plein et le décale. La saisie est lue par `parseSetFieldInput` (INVARIANTS §2.4) :
 * une valeur inexploitable n'est jamais transmise.
 */
export function NumberPad({
  field,
  value,
  onSubmit,
  onClose,
}: {
  field: "weight" | "reps";
  value: number | null;
  onSubmit: (value: number) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const isWeight = field === "weight";
  const parsed = parseSetFieldInput(field, text);
  const valid = parsed.kind === "value" && (isWeight || parsed.value > 0);

  const press = (key: string) => {
    if (key === "⌫") setText((t) => t.slice(0, -1));
    else if (key !== "," || (isWeight && !text.includes(",")))
      setText((t) => (t + key).slice(0, MAX_LENGTH));
  };
  const submit = () => {
    if (valid) onSubmit(parsed.value);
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
    <Sheet title={isWeight ? "Quelle charge ?" : "Combien de reps ?"} onClose={onClose}>
      <p
        aria-live="polite"
        className="text-center font-card text-[84px] font-extrabold leading-[0.95] tabular-nums"
      >
        <span className={text === "" ? "text-foreground/25" : undefined}>
          {text || (value === null ? "0" : formatWeight(value))}
        </span>
        <span className="ml-1.5 font-sans text-[18px] font-semibold text-muted-foreground">
          {isWeight ? "kg" : "reps"}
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
        disabled={text !== "" && !valid}
        className="mt-2 h-16 w-full rounded-3xl bg-primary-bright font-card text-[28px] font-extrabold text-background active:scale-[0.98] disabled:opacity-40"
      >
        OK
      </button>
    </Sheet>
  );
}
