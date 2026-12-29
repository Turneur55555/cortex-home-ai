import {
  CALORIE_STRATEGY_RATES,
  type CalorieStrategyGoal,
  type TargetRate,
} from "@/lib/fitness/calorieStrategy";
import { cn } from "@/lib/utils";

export const GOAL_LABELS: Record<CalorieStrategyGoal, string> = {
  fat_loss: "Perte de gras",
  maintenance: "Maintien",
  muscle_gain: "Prise de masse",
};

/** Rangée de choix exclusifs. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Partial<Record<T, string>>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex rounded-2xl bg-white/[0.06] p-1">
      {(Object.entries(options) as Array<[T, string]>).map(([option, label]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            "min-h-[38px] min-w-0 flex-1 rounded-xl px-1 text-[13px] font-semibold",
            value === option ? "bg-white/[0.14] text-foreground" : "text-[#a3a3b3]",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Rythmes proposés pour un objectif ; rien pour le maintien, qui n'en a pas. */
export function RatePicker({
  goal,
  value,
  onChange,
  disabled,
  className,
}: {
  goal: CalorieStrategyGoal;
  value: TargetRate | null;
  onChange: (rate: TargetRate) => void;
  disabled?: boolean;
  className?: string;
}) {
  if (goal === "maintenance") return null;
  return (
    <div role="group" aria-label="Rythme" className={cn("flex gap-1.5", className)}>
      {Object.entries(CALORIE_STRATEGY_RATES[goal]).map(([rate, { label }]) => (
        <button
          key={rate}
          type="button"
          aria-pressed={value === rate}
          onClick={() => onChange(rate as TargetRate)}
          disabled={disabled}
          className={cn(
            "min-h-[42px] flex-1 rounded-2xl border px-2 text-[13px] font-semibold disabled:opacity-60",
            value === rate
              ? "border-primary-glow/60 bg-primary/15 text-foreground"
              : "border-white/10 text-[#a3a3b3]",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
