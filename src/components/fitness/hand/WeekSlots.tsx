import { Check, Moon } from "lucide-react";
import { BodyShotView } from "@/components/fitness/hand/BodyShotView";
import type { BodyShot } from "@/lib/fitness/sessionHand";
import {
  DAY_INITIALS,
  DAY_NAMES,
  describePlanDay,
  type IsoDay,
  type TemplateSummary,
  type WeekDayView,
} from "@/lib/fitness/weeklyPlan";
import { cn } from "@/lib/utils";

/** La semaine, une petite carte par jour. Toucher un jour le règle, y lâcher une séance la programme. */
export function WeekSlots({
  week,
  bodyOf,
  templatesById,
  over,
  onDay,
}: {
  week: readonly WeekDayView[];
  bodyOf: (day: WeekDayView) => BodyShot | null;
  templatesById: ReadonlyMap<string, TemplateSummary> | null;
  /** Le jour visé par la carte en vol. */
  over: IsoDay | null;
  onDay: (day: IsoDay) => void;
}) {
  const next = week.find(({ state }) => state === "today" || state === "upcoming");
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {week.map((day) => {
        const body = bodyOf(day);
        const isDone = day.state === "done";
        const isNext = day === next;
        const isMissed = day.state === "missed";
        const { full } = describePlanDay(day.plan, templatesById);
        const number = Number(day.date.slice(-2));
        return (
          <button
            key={day.date}
            type="button"
            data-plan-day={day.dayOfWeek}
            onClick={() => onDay(day.dayOfWeek)}
            aria-current={day.isToday ? "date" : undefined}
            aria-label={`${DAY_NAMES[day.dayOfWeek]} ${number}, ${full}${isDone ? ", faite" : isMissed ? ", manquée" : ""}. Changer`}
            className="flex min-w-0 flex-col items-center active:opacity-70"
          >
            <span
              className={cn(
                "text-[12px] font-bold text-[#a3a3b3]",
                day.isToday && "text-foreground",
              )}
            >
              {DAY_INITIALS[day.dayOfWeek]}
            </span>
            <span
              className={cn(
                "relative mt-1.5 flex h-[66px] w-full items-center justify-center rounded-[13px] border",
                isDone
                  ? "border-emerald-400/40 bg-[#0f1f1a]"
                  : isNext
                    ? "border-primary-glow bg-[radial-gradient(circle,#4a3a10,#17140c)]"
                    : body
                      ? "border-white/[0.11] bg-[#17161d]"
                      : "border-dashed border-white/20",
                over === day.dayOfWeek && "scale-110 border-solid border-primary-glow bg-[#4a3a10]",
              )}
            >
              {body ? (
                <BodyShotView
                  body={body}
                  tone={isMissed ? "ghost" : "gold"}
                  className="h-[45px] w-[38px]"
                />
              ) : (
                day.plan?.kind === "rest" && <Moon aria-hidden className="h-4 w-4 text-[#8f8f9e]" />
              )}
              {isDone && (
                <span className="absolute -right-1 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-[#0b0a0f]">
                  <Check aria-hidden className="h-3 w-3" strokeWidth={3.4} />
                </span>
              )}
            </span>
            <span
              className={cn(
                "mt-1.5 font-card text-[17px] font-extrabold leading-none",
                isNext ? "text-primary-glow" : "text-[#c3c3cf]",
              )}
            >
              {number}
            </span>
          </button>
        );
      })}
    </div>
  );
}
