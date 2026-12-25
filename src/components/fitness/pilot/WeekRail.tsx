import {
  DAY_INITIALS,
  DAY_NAMES,
  describePlanDay,
  type TemplateSummary,
  type WeekDayView,
} from "@/lib/fitness/weeklyPlan";
import { cn } from "@/lib/utils";

/** La semaine en sept touches : le jour choisi est plein, un jour fait porte un point. */
export function WeekRail({
  week,
  selected,
  templatesById,
  onSelect,
}: {
  week: readonly WeekDayView[];
  selected: string;
  templatesById: ReadonlyMap<string, TemplateSummary> | null;
  onSelect: (date: string) => void;
}) {
  return (
    <div className="flex gap-1.5">
      {week.map((day) => {
        const isSelected = day.date === selected;
        const isDone = day.state === "done";
        const number = Number(day.date.slice(-2));
        const what = describePlanDay(day.plan, templatesById).full;
        return (
          <button
            key={day.date}
            type="button"
            onClick={() => onSelect(day.date)}
            aria-pressed={isSelected}
            aria-current={day.isToday ? "date" : undefined}
            aria-label={`${DAY_NAMES[day.dayOfWeek]} ${number}, ${what}${isDone ? ", faite" : ""}`}
            className={cn(
              "flex h-[58px] min-w-0 flex-1 flex-col items-center justify-center rounded-2xl",
              isSelected ? "bg-foreground text-background" : "bg-white/[0.06] active:bg-white/10",
              !isSelected && day.isToday && "ring-1 ring-inset ring-white/30",
              !isSelected && !isDone && !day.isTrainingPlanned && "text-muted-foreground",
            )}
          >
            <span className="text-[12px] font-semibold leading-4 opacity-80">
              {DAY_INITIALS[day.dayOfWeek]}
            </span>
            <span className="font-card text-[22px] font-bold leading-none">{number}</span>
            <span
              className={cn(
                "mt-1 h-[5px] w-[5px] rounded-full",
                isDone && (isSelected ? "bg-primary" : "bg-primary-bright"),
              )}
            />
          </button>
        );
      })}
    </div>
  );
}
