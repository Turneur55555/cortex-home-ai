import { writtenDay } from "@/lib/dates";
import { shortTonnage } from "@/lib/fitness/strength";
import type { BoardDay } from "@/lib/fitness/weekBoard";
import { cn } from "@/lib/utils";

const BAR_AREA_PX = 84;

/** Les sept jours : la charge, la séance, le cours. Un jour vécu s'ouvre au toucher. */
export function WeekDays({
  days,
  maxDayKg,
  onOpen,
}: {
  days: readonly BoardDay[];
  maxDayKg: number;
  onOpen: (day: BoardDay) => void;
}) {
  return (
    <ul className="mt-5 grid grid-cols-7 items-end gap-1.5">
      {days.map((day) => (
        <li key={day.date} className="min-w-0">
          <Day day={day} maxDayKg={maxDayKg} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

function Day({
  day,
  maxDayKg,
  onOpen,
}: {
  day: BoardDay;
  maxDayKg: number;
  onOpen: (day: BoardDay) => void;
}) {
  const muscu = day.sessions.filter((session) => session.isMuscu);
  const course = day.sessions.find((session) => !session.isMuscu);
  const main = muscu[0]?.label;
  const body = (
    <>
      <span className="mb-1 h-4 whitespace-nowrap font-card text-[14px] font-bold leading-4 text-[#d9d9e2]">
        {day.tonnageKg > 0 ? shortTonnage(day.tonnageKg) : ""}
      </span>
      <span
        aria-hidden
        className={cn(
          "w-full max-w-6",
          day.tonnageKg > 0
            ? "rounded-t-[5px] bg-[linear-gradient(180deg,var(--primary-glow),var(--primary))]"
            : "h-[3px] rounded-[3px] bg-[#33323d]",
        )}
        style={
          day.tonnageKg > 0
            ? { height: Math.max(4, (day.tonnageKg / Math.max(maxDayKg, 1)) * BAR_AREA_PX) }
            : undefined
        }
      />
      <span
        className={cn(
          "mt-2 h-[15px] whitespace-nowrap text-[12px] leading-[15px]",
          main ? "font-bold" : course ? "font-bold text-violet-300" : "font-medium text-[#6d6d7c]",
        )}
      >
        {main ?? course?.label ?? (day.when === "future" ? "" : "Repos")}
      </span>
      <span
        className={cn(
          "mt-0.5 text-[11px] leading-[15px]",
          day.when === "today" ? "font-bold text-primary-glow" : "text-[#a3a3b3]",
        )}
      >
        {day.initial}
      </span>
      <span className="mt-0.5 h-3.5 whitespace-nowrap text-[10.5px] font-bold leading-[14px] text-violet-300">
        {main && course ? course.label : muscu.length > 1 ? `+${muscu.length - 1}` : ""}
      </span>
    </>
  );
  const layout = "flex w-full flex-col items-center";
  if (day.sessions.length === 0) return <div className={layout}>{body}</div>;
  const name = writtenDay(day.date, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return (
    <button
      type="button"
      onClick={() => onOpen(day)}
      aria-label={`${name} : ${day.sessions.map((session) => session.label).join(" et ")}`}
      className={`${layout} active:opacity-70`}
    >
      {body}
    </button>
  );
}
