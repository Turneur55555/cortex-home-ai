import {
  CALORIE_STRATEGY_RATES,
  type CalorieStrategyGoal,
  type TargetRate,
} from "@/lib/fitness/calorieStrategy";

export const GOAL_LABELS: Record<CalorieStrategyGoal, string> = {
  fat_loss: "Perte de gras",
  maintenance: "Maintien",
  muscle_gain: "Prise de masse",
};

/** Rangée de choix exclusifs, option active en dégradé. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex rounded-xl border border-border bg-card/50 p-0.5">
      {(Object.entries(options) as Array<[T, string]>).map(([option, label]) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={
            "flex-1 rounded-lg py-1.5 text-[11px] font-semibold transition-colors " +
            (value === option
              ? "bg-gradient-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground")
          }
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
  className = "",
}: {
  goal: CalorieStrategyGoal;
  value: TargetRate | null;
  onChange: (rate: TargetRate) => void;
  disabled?: boolean;
  className?: string;
}) {
  if (goal === "maintenance") return null;
  return (
    <div className={`flex gap-1.5 ${className}`}>
      {Object.entries(CALORIE_STRATEGY_RATES[goal]).map(([rate, { label }]) => (
        <button
          key={rate}
          type="button"
          onClick={() => onChange(rate as TargetRate)}
          disabled={disabled}
          className={
            "flex-1 rounded-full border px-2 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-60 " +
            (value === rate
              ? "border-primary bg-primary/10 text-foreground"
              : "border-border bg-surface text-muted-foreground")
          }
        >
          {label}
        </button>
      ))}
    </div>
  );
}
