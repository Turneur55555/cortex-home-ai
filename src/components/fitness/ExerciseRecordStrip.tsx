import { ChevronRight } from "lucide-react";
import type { computeLegends } from "@/lib/fitness/chronicles";

type ExerciseRecord = ReturnType<typeof computeLegends>[number];

/** Les records d'une liste d'exercices, du plus pratiqué au moins pratiqué. */
export function ExerciseRecordStrip({
  records,
  onOpen,
}: {
  records: ExerciseRecord[];
  onOpen: (record: ExerciseRecord) => void;
}) {
  return (
    <ul className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3.5">
      {records.map((r) => (
        <li key={r.key}>
          <button
            type="button"
            onClick={() => onOpen(r)}
            className="flex w-full items-center gap-3 py-3 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold first-letter:uppercase">
                {r.name}
              </span>
              <span className="block text-[12px] text-muted-foreground">
                {r.sessions} séances
                {r.progressionPct !== null && r.progressionPct > 0
                  ? `, +${r.progressionPct} % depuis la première`
                  : ""}
              </span>
            </span>
            {r.pr > 0 ? (
              <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-primary-glow">
                {r.pr.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg
              </span>
            ) : (
              <span className="shrink-0 text-[12px] text-muted-foreground">Poids du corps</span>
            )}
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        </li>
      ))}
    </ul>
  );
}
