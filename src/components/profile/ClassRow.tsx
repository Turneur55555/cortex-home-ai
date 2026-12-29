import { useMemo, useState } from "react";
import { Swords } from "lucide-react";
import { DragSheet } from "@/components/shared/DragSheet";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import { Row } from "@/components/shared/Rows";
import { computeCharacterClass, type CharacterClassResult } from "@/lib/profile/characterClass";

/**
 * « Ta classe » : le surnom tiré des mouvements que tu fais le plus (`lib/profile/characterClass.ts`).
 * La ligne ne porte que le nom ; pourquoi celle-là, et ce qui la ferait changer, sont dans sa feuille.
 */
export function ClassRow({ workouts }: { workouts: Parameters<typeof computeCharacterClass>[0] }) {
  const [open, setOpen] = useState(false);
  const result = useMemo(() => computeCharacterClass(workouts), [workouts]);
  if (!result) return null;
  return (
    <>
      <Row
        icon={Swords}
        title="Ta classe"
        detail={result.className}
        onClick={() => setOpen(true)}
      />
      <DragSheet
        open={open}
        title={result.className}
        subtitle={`${result.dominantShare} % de tes charges viennent de cette famille de mouvements.`}
        onClose={() => setOpen(false)}
      >
        <ClassDetail result={result} />
      </DragSheet>
    </>
  );
}

function ClassDetail({ result }: { result: CharacterClassResult }) {
  const second = result.breakdown[1];
  return (
    <div className="pb-4">
      <ul>
        {result.breakdown.slice(0, 6).map((family) => (
          <li key={family.family} className="border-t border-white/[0.07] py-3 first:border-t-0">
            <p className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-[14.5px] font-semibold">
                {family.className}
              </span>
              <span className="shrink-0 font-card text-[23px] font-extrabold leading-none">
                {family.share} %
              </span>
            </p>
            {family.topExerciseName && (
              <p className="truncate text-[12.5px] text-[#a3a3b3] first-letter:uppercase">
                {family.topExerciseName}
              </p>
            )}
            <span className="mt-1.5 block h-[5px] overflow-hidden rounded-full bg-white/[0.07]">
              <span
                className="block h-full rounded-full bg-[linear-gradient(90deg,var(--primary),var(--primary-glow))]"
                style={{ width: `${family.share}%` }}
              />
            </span>
          </li>
        ))}
      </ul>
      {second && (
        <p className={`mt-3 ${SOFT_TEXT}`}>
          Assez de séances du côté « {second.className} », et ta classe changera.
        </p>
      )}
    </div>
  );
}
