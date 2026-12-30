import { ChevronRight } from "lucide-react";
import { DragSheet } from "@/components/shared/DragSheet";
import { writtenDay } from "@/lib/dates";
import { shortTonnage } from "@/lib/fitness/strength";
import type { BoardDay } from "@/lib/fitness/weekBoard";
import { describeMinutes } from "@/lib/fitness/weeklyReport";
import { cn } from "@/lib/utils";

/** Un jour avec plusieurs séances (la salle et le Lagree) : on choisit laquelle relire. */
export function DaySheet({
  day,
  onOpenSession,
  onClose,
}: {
  day: BoardDay | null;
  onOpenSession: (id: string) => void;
  onClose: () => void;
}) {
  const title = day
    ? writtenDay(day.date, {
        weekday: "long",
        day: "numeric",
        month: "long",
      })
    : "";
  return (
    <DragSheet
      open={day !== null}
      title={title.charAt(0).toLocaleUpperCase("fr-FR") + title.slice(1)}
      onClose={onClose}
    >
      <ul className="pb-3">
        {day?.sessions.map((session) => (
          <li key={session.id} className="border-t border-white/[0.07] first:border-t-0">
            <button
              type="button"
              onClick={() => onOpenSession(session.id)}
              className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left active:opacity-70"
            >
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block truncate text-[15px] font-bold",
                    !session.isMuscu && "text-violet-300",
                  )}
                >
                  {session.name}
                </span>
                {session.minutes !== null && (
                  <span className="mt-0.5 block text-[12.5px] text-[#a3a3b3]">
                    {describeMinutes(session.minutes)}
                  </span>
                )}
              </span>
              {session.tonnageKg > 0 && (
                <span className="shrink-0 font-card text-[25px] font-extrabold leading-none">
                  {shortTonnage(session.tonnageKg)}
                </span>
              )}
              <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[#8f8f9e]" />
            </button>
          </li>
        ))}
      </ul>
    </DragSheet>
  );
}
