import { useState } from "react";
import { toast } from "sonner";
import { MAIN_BUTTON, SOFT_BUTTON } from "@/components/shared/noteStyles";
import { useAddBodyMeasurement } from "@/hooks/useBodyTracking";
import { parseWeightKg, WEIGHT_MAX_KG, WEIGHT_MIN_KG } from "@/lib/fitness/weightLog";
import { cn } from "@/lib/utils";

const STEP_KG = 0.1;
const format = (kg: number) => kg.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

/** La pesée du jour : partir du dernier poids, ajuster ou taper le chiffre, valider. */
export function WeighInEntry({
  lastWeightKg,
  today,
  onSaved,
}: {
  lastWeightKg: number;
  today: string;
  onSaved?: () => void;
}) {
  const add = useAddBodyMeasurement();
  const [text, setText] = useState(format(lastWeightKg));

  const step = (direction: 1 | -1) => {
    const next = (parseWeightKg(text) ?? lastWeightKg) + direction * STEP_KG;
    if (parseWeightKg(String(next)) !== null) setText(format(Math.round(next * 10) / 10));
  };
  const save = () => {
    const weight = parseWeightKg(text);
    if (weight === null) {
      toast.error(`Indique un poids entre ${WEIGHT_MIN_KG} et ${WEIGHT_MAX_KG} kg`);
      return;
    }
    add.mutate({ date: today, weight }, { onSuccess: () => onSaved?.() });
  };

  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <button
        type="button"
        aria-label="100 grammes de moins"
        onClick={() => step(-1)}
        className={cn(SOFT_BUTTON, "w-11 px-0 text-[22px]")}
      >
        −
      </button>
      <input
        aria-label="Poids en kilos"
        inputMode="decimal"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onFocus={(event) => event.target.select()}
        className="h-11 w-[58px] rounded-xl bg-transparent text-center text-[19px] font-extrabold tabular-nums outline-none focus:bg-white/[0.06]"
      />
      <button
        type="button"
        aria-label="100 grammes de plus"
        onClick={() => step(1)}
        className={cn(SOFT_BUTTON, "w-11 px-0 text-[22px]")}
      >
        +
      </button>
      <button type="submit" disabled={add.isPending} className={MAIN_BUTTON}>
        OK
      </button>
    </form>
  );
}
