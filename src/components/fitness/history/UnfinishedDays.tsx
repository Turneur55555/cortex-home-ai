import { ChevronRight } from "lucide-react";
import { PLAIN_CARD, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useMealMonth } from "@/hooks/useMealMonth";
import { MEAL_LABELS } from "@/lib/nutrition/meals";

/** Sous la journée d'aujourd'hui : celles qui restent à finir, pour qu'elles ne dorment pas dans un menu. */
export function UnfinishedDays({ onOpen }: { onOpen: () => void }) {
  const { month } = useMealMonth({ live: false });
  const count = month?.toFinish.length ?? 0;
  if (!month || count === 0) return null;
  const { missing } = month;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`${PLAIN_CARD} flex w-full items-center gap-3 py-3 text-left active:scale-[0.99]`}
    >
      <span
        aria-hidden
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-4 border-white/10 border-r-warning border-t-warning font-card text-[20px] font-extrabold"
      >
        {count}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold leading-5">
          <span className="sr-only">{count} </span>
          {count > 1 ? "Journées à finir" : "Journée à finir"}
        </span>
        <span className={SOFT_TEXT}>
          {missing
            ? `C'est ${count > 1 ? "surtout " : ""}le ${MEAL_LABELS[missing.meal].toLowerCase()} qui manque.`
            : "Il leur manque un repas."}
        </span>
      </span>
      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[#a9a9b8]" />
    </button>
  );
}
