import { KICKER, PLAIN_CARD, SOFT_TEXT } from "@/components/shared/noteStyles";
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

/**
 * « Repas notés en entier » : un carré par jour, une colonne par semaine. Tant qu'il manque des jours,
 * l'écart entre le prévu et le réel ne s'explique pas (`explainsGap`).
 */
export function MealJournalCard({
  since,
  explainsGap,
}: {
  since: string | null;
  explainsGap: boolean;
}) {
  const { journal, isLoading, failed } = useMealJournal(since);
  if (isLoading) return <Skeleton className="h-[257px] w-full rounded-3xl" aria-busy="true" />;
  if (failed) {
    return (
      <section aria-label="Repas notés" className={PLAIN_CARD}>
        <p className={KICKER}>Repas notés en entier</p>
        <p className={`mt-2 ${SOFT_TEXT}`}>Ton journal ne se charge pas. Vérifie ta connexion.</p>
      </section>
    );
  }
  const noted = journal?.weeks.some(({ days }) => days.some((day) => day && day !== "empty"));
  if (!journal || !noted) return null;

  const count = `${journal.complete} jour${journal.complete > 1 ? "s" : ""} sur ${journal.days}`;
  return (
    <section aria-label="Repas notés" className={PLAIN_CARD}>
      <div className="flex items-baseline justify-between gap-3">
        <p className={KICKER}>Repas notés en entier</p>
        <p className="shrink-0 text-[13px] font-bold">{count}</p>
      </div>
      <div
        role="img"
        aria-label={`Les huit dernières semaines : ${count}`}
        className="mt-3 grid grid-cols-[14px_repeat(8,1fr)] gap-[5px]"
      >
        {DAY_NAMES.map((name, day) => (
          <div key={day} className="contents">
            <span
              className={cn(
                "text-[10.5px] font-bold leading-[13px]",
                day > 4 ? "text-primary-bright" : "text-[#a9a9b8]",
              )}
            >
              {name}
            </span>
            {journal.weeks.map(({ monday, days }) => (
              <span
                key={monday}
                className={cn("h-[13px] rounded-[5px]", days[day] && CELL[days[day]])}
              />
            ))}
          </div>
        ))}
      </div>
      <p className="mt-2.5 flex gap-3.5 text-[11px] text-[#a9a9b8]">
        {(Object.keys(LEGEND) as JournalDay[]).map((state) => (
          <span key={state} className="flex items-center gap-1.5">
            <span className={cn("h-2.5 w-4 rounded-[4px]", CELL[state])} />
            {LEGEND[state]}
          </span>
        ))}
      </p>
      <p className={`mt-2 ${SOFT_TEXT}`}>
        <b className="text-foreground">{describeGap(journal.gap)}</b>{" "}
        {journal.gap.kind === "none"
          ? "Tes moyennes de calories sont fiables."
          : explainsGap
            ? "Sans ces journées, impossible de savoir d'où vient l'écart."
            : "Tes moyennes n'en tiennent pas compte."}
      </p>
    </section>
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
