import { useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import { RAISED_SURFACE, SOFT_BUTTON } from "@/components/shared/noteStyles";
import { writtenDay } from "@/lib/dates";

/** « Samedi 26 déc. » aujourd'hui, « Mer. 23 déc. » un autre jour, l'année si ce n'est pas la nôtre. */
function dayLabel(date: string, today: string): string {
  const label = writtenDay(date, {
    day: "numeric",
    month: "short",
    ...(date.slice(0, 4) === today.slice(0, 4)
      ? { weekday: date === today ? "long" : "short" }
      : { year: "numeric" }),
  });
  return label.charAt(0).toLocaleUpperCase("fr-FR") + label.slice(1);
}

const ARROW =
  "flex h-11 w-11 shrink-0 items-center justify-center text-[#c3c3cf] active:scale-90 active:text-foreground";

/** La journée affichée : un jour en arrière, un jour en avant, une date au choix, les outils. */
export function DayHeader({
  date,
  today,
  onChange,
  onOpenTools,
}: {
  date: string;
  today: string;
  onChange: (date: string) => void;
  onOpenTools: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const shift = (days: number) => onChange(format(addDays(parseISO(date), days), "yyyy-MM-dd"));
  return (
    // `-ml-3.5` : la zone de 44 px déborde, la flèche elle-même s'aligne sur les cartes.
    <header className="relative -ml-3.5 -mb-1 flex h-11 items-center">
      <button type="button" onClick={() => shift(-1)} aria-label="Jour précédent" className={ARROW}>
        <ChevronLeft aria-hidden className="h-[22px] w-[22px]" />
      </button>
      <h1 className="-mx-[7px] min-w-0">
        <button
          type="button"
          onClick={() => setPicking((open) => !open)}
          aria-expanded={picking}
          className="block h-11 max-w-full truncate font-card text-2xl font-extrabold tracking-[-0.2px] min-[390px]:text-[28px]"
        >
          {dayLabel(date, today)}
        </button>
      </h1>
      <button type="button" onClick={() => shift(1)} aria-label="Jour suivant" className={ARROW}>
        <ChevronRight aria-hidden className="h-[22px] w-[22px]" />
      </button>
      <div className="ml-auto flex shrink-0 gap-2 pl-1">
        {date !== today && (
          <button type="button" onClick={() => onChange(today)} className={SOFT_BUTTON}>
            Aujourd'hui
          </button>
        )}
        <button
          type="button"
          onClick={onOpenTools}
          aria-label="Outils nutrition"
          className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/[0.09] active:scale-95"
        >
          <MoreHorizontal aria-hidden className="h-5 w-5" />
        </button>
      </div>
      {picking && (
        <div
          className={`${RAISED_SURFACE} absolute left-3.5 top-12 z-20 rounded-2xl border border-white/[0.09] p-2 shadow-elevated`}
        >
          <input
            type="date"
            aria-label="Aller à une date"
            value={date}
            onChange={(e) => {
              if (!e.target.value) return;
              onChange(e.target.value);
              setPicking(false);
            }}
            className="h-11 rounded-xl bg-white/[0.06] px-3 text-sm outline-none focus:ring-1 focus:ring-primary-bright"
          />
        </div>
      )}
    </header>
  );
}
