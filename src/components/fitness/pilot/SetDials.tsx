import { Minus, Plus } from "lucide-react";
import type { PerformedSet } from "@/lib/fitness/performedSets";
import { formatWeight, stepReps, stepWeight } from "@/lib/fitness/pilot";
import {
  describeSeconds,
  formatClock,
  heldFor,
  heldSeconds,
  stepHold,
  type EffortField,
} from "@/lib/fitness/timedSets";
import { cn } from "@/lib/utils";

/** Ce qui se saisit au pavé. */
export type SetField = "weight" | EffortField;

/** Largeur des caractères de la police des chiffres, en em : elle cale leur taille. */
const NARROW: Record<string, number> = { ",": 0.23, ":": 0.25, "1": 0.3 };
const textWidth = (text: string) =>
  [...text].reduce((total, char) => total + (NARROW[char] ?? 0.47), 0);

/** Les deux chiffres d'une série, qu'on lit de loin et qu'on change d'un toucher. */
export function SetDials({
  draft,
  timed,
  isBodyweight,
  better,
  className,
  onChange,
  onEdit,
}: {
  draft: PerformedSet;
  /** La série se compte en secondes (`lib/fitness/timedSets.ts`). */
  timed: boolean;
  /** L'exercice se fait au poids du corps : la charge est celle qu'on y ajoute. */
  isBodyweight: boolean;
  /** Ce qui dépasse la dernière fois se voit sur le chiffre. */
  better: { weight: boolean; effort: boolean };
  className?: string;
  onChange: (draft: PerformedSet) => void;
  onEdit: (field: SetField) => void;
}) {
  const { weight, reps } = draft;
  const held = heldSeconds(draft);
  const load = weight === null ? "?" : `${isBodyweight ? "+" : ""}${formatWeight(weight)}`;
  return (
    <div className={cn("grid shrink-0 grid-cols-2 gap-3.5", className)}>
      <Dial
        text={load}
        unit="kg"
        label={`Charge : ${load} kilos. Modifier`}
        highlighted={better.weight}
        onEdit={() => onEdit("weight")}
        stepLabels={["Moins lourd", "Plus lourd"]}
        onStep={(direction) => onChange({ ...draft, weight: stepWeight(weight, direction) })}
      />
      {timed ? (
        <Dial
          text={held === null ? "?" : formatClock(held)}
          unit="min"
          label={`Temps : ${held === null ? "à indiquer" : describeSeconds(held)}. Modifier`}
          highlighted={better.effort}
          onEdit={() => onEdit("time")}
          stepLabels={["Cinq secondes de moins", "Cinq secondes de plus"]}
          onStep={(direction) => onChange({ weight, ...heldFor(stepHold(held, direction)) })}
        />
      ) : (
        <Dial
          text={reps === null ? "?" : String(reps)}
          unit="reps"
          label={`Répétitions : ${reps ?? "à indiquer"}. Modifier`}
          highlighted={better.effort}
          onEdit={() => onEdit("reps")}
          stepLabels={["Une répétition de moins", "Une répétition de plus"]}
          onStep={(direction) => onChange({ weight, reps: stepReps(reps, direction) })}
        />
      )}
    </div>
  );
}

/** Un chiffre qu'on lit de loin, et ses deux touches. */
function Dial({
  text,
  unit,
  label,
  highlighted,
  stepLabels,
  onEdit,
  onStep,
}: {
  text: string;
  unit: string;
  label: string;
  highlighted: boolean;
  stepLabels: [less: string, more: string];
  onEdit: () => void;
  onStep: (direction: 1 | -1) => void;
}) {
  const step = "flex h-[54px] flex-1 items-center justify-center rounded-[18px] bg-white/[0.08]";
  return (
    <div className="flex flex-col gap-2 [container-type:inline-size]">
      <button
        type="button"
        onClick={onEdit}
        aria-label={label}
        className="flex h-[clamp(80px,12dvh,106px)] items-end justify-center rounded-2xl active:bg-white/5"
      >
        <span className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span
            className={cn(
              "font-card font-extrabold leading-[0.85] tracking-[-0.02em]",
              highlighted && "text-primary-glow",
            )}
            style={{
              // Le chiffre et son unité tiennent dans la colonne, quels qu'ils soient.
              fontSize: `min(clamp(84px, 13.5dvh, 118px), calc((100cqw - ${unit === "kg" ? 28 : 46}px) / ${textWidth(text)}))`,
            }}
          >
            {text}
          </span>
          <span className="text-[18px] font-semibold text-muted-foreground">{unit}</span>
        </span>
      </button>
      <div className="flex gap-2">
        <button
          type="button"
          aria-label={stepLabels[0]}
          onClick={() => onStep(-1)}
          className={cn(step, "active:bg-white/20")}
        >
          <Minus aria-hidden className="h-6 w-6" />
        </button>
        <button
          type="button"
          aria-label={stepLabels[1]}
          onClick={() => onStep(1)}
          className={cn(step, "active:bg-white/20")}
        >
          <Plus aria-hidden className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}
