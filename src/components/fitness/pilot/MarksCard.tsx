import { formatWeight } from "@/lib/fitness/pilot";
import type { SessionMark } from "@/lib/fitness/sessionMarks";

const NUMBERS = ["", "Une marque", "Deux marques", "Trois marques"];

/** Avant la séance : ce qui stagne, et le plus petit pas pour en sortir (`sessionMarks.ts`). */
export function MarksCard({ marks }: { marks: readonly SessionMark[] }) {
  if (marks.length === 0) return null;
  return (
    <section
      aria-label="Marques à battre"
      className="mt-4 rounded-[22px] border border-primary-bright/45 bg-[#17130a] px-4 pb-1.5 pt-4"
    >
      <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary-bright">
        {NUMBERS[marks.length]} à battre
      </h2>
      <p className="mb-3 mt-1.5 text-[13.5px] leading-snug text-[#c9c9d4]">
        Une répétition de plus sur une seule série. Le reste ne change pas.
      </p>
      <ul>
        {marks.map((mark) => (
          <li key={mark.key} className="border-t border-white/10 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 text-[15px] font-bold leading-tight">{mark.name}</span>
              <span className="shrink-0 font-card text-[21px] font-bold leading-none">
                {(mark.weight ?? 0) > 0 ? `${formatWeight(mark.weight!)} kg` : "corps"}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <span className="text-[13px] text-[#c9c9d4]">
                {mark.streak} séances à {mark.fromReps} répétitions
              </span>
              <span className="shrink-0 font-card text-[19px] font-bold leading-none">
                <span className="text-[#a9a9b8]">{mark.fromReps}</span> <span aria-hidden>→</span>
                <span className="sr-only"> vise </span>{" "}
                <span className="text-primary-bright">{mark.toReps} rép.</span>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
