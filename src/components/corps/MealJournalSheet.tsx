import { DragSheet } from "@/components/shared/DragSheet";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useMealJournal } from "@/hooks/useMealJournal";
import type { JournalDay, JournalGap } from "@/lib/nutrition/mealJournal";
import { cn } from "@/lib/utils";

const DAY_NAMES = ["L", "M", "M", "J", "V", "S", "D"];
const CELL: Record<JournalDay, string> = {
  complete: "bg-[linear-gradient(100deg,var(--primary),var(--primary-glow))]",
  started: "bg-primary/25",
  empty: "bg-white/[0.07]",
};
const LEGEND: Record<JournalDay, string> = {
  complete: "complet",
  started: "commencé",
  empty: "rien",
};

/** « Repas notés » : un carré par jour, une colonne par semaine, depuis le début de l'objectif. */
export function MealJournalSheet({
  open,
  since,
  onClose,
}: {
  open: boolean;
  since: string | null;
  onClose: () => void;
}) {
  const { journal, isLoading, failed } = useMealJournal(since);
  const count =
    journal && `${journal.complete} jour${journal.complete > 1 ? "s" : ""} sur ${journal.days}`;
  return (
    <DragSheet
      open={open}
      title="Repas notés"
      subtitle={count ? `En entier : ${count}` : undefined}
      onClose={onClose}
    >
      {isLoading && <Skeleton className="mb-4 h-52 w-full rounded-3xl" aria-busy="true" />}
      {failed && (
        <p className={`pb-4 ${SOFT_TEXT}`}>Ton journal ne se charge pas. Vérifie ta connexion.</p>
      )}
      {journal && (
        <div className="pb-4">
          <div
            role="img"
            aria-label={`Les huit dernières semaines : ${count}`}
            className="grid grid-cols-[16px_repeat(8,1fr)] gap-1.5"
          >
            {DAY_NAMES.map((name, day) => (
              <div key={day} className="contents">
                <span
                  className={cn(
                    "text-[12px] font-bold leading-[18px]",
                    day > 4 ? "text-primary-bright" : "text-[#a9a9b8]",
                  )}
                >
                  {name}
                </span>
                {journal.weeks.map(({ monday, days }) => (
                  <span
                    key={monday}
                    className={cn("h-[18px] rounded-[6px]", days[day] && CELL[days[day]])}
                  />
                ))}
              </div>
            ))}
          </div>
          <p className="mt-3 flex gap-3.5 text-[12px] text-[#a9a9b8]">
            {(Object.keys(LEGEND) as JournalDay[]).map((state) => (
              <span key={state} className="flex items-center gap-1.5">
                <span className={cn("h-3 w-5 rounded-[4px]", CELL[state])} />
                {LEGEND[state]}
              </span>
            ))}
          </p>
          <p className={`mt-3 ${SOFT_TEXT}`}>
            <b className="text-foreground">{describeGap(journal.gap)}</b>{" "}
            {journal.gap.kind === "none"
              ? "Tes moyennes de calories sont fiables."
              : "Une journée compte quand le déjeuner et le dîner sont notés, ou quand tu la boucles."}
          </p>
        </div>
      )}
    </DragSheet>
  );
}

function describeGap(gap: JournalGap): string {
  switch (gap.kind) {
    case "none":
      return "Presque tout est noté.";
    case "weekend":
      return `Le week-end : ${gap.complete} jour${gap.complete > 1 ? "s" : ""} sur ${gap.days}.`;
    case "dinner":
      return `Le dîner manque ${gap.days} fois.`;
    case "days":
      return `Il manque ${gap.days} jour${gap.days > 1 ? "s" : ""}.`;
  }
}
