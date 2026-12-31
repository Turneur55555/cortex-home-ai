import { BodyHeat } from "@/components/fitness/BodyHeat";
import type { MuscleFamilyId } from "@/lib/fitness/chronicles";
import { shortTonnage } from "@/lib/fitness/strength";
import type { Heat, HeatedFamily } from "@/lib/fitness/weekBoard";
import { cn } from "@/lib/utils";

const HEAT_BACKGROUND: Record<Heat, string> = {
  0: "bg-heat-0",
  1: "bg-heat-1",
  2: "bg-heat-2",
  3: "bg-heat-3",
  4: "bg-heat-4",
};

/** Le travail d'une famille en deux mots : des tonnes, ou des séries quand rien n'est chargé. L'unité des
 *  séries s'écrit en petit : à côté, le nom de la famille doit tenir. */
function Work({ family: { volume, sets } }: { family: HeatedFamily }) {
  if (volume > 0) return shortTonnage(volume);
  if (sets === 0) return "0";
  return (
    <>
      {sets}
      <span className="ml-1 font-sans text-[11px] font-semibold text-[#c3c3cf]">
        série{sets > 1 ? "s" : ""}
      </span>
    </>
  );
}

/** Le corps allumé, et à côté les six familles en chiffres. Toucher l'un ou l'autre ouvre le détail. */
export function FamilyBoard({
  families,
  onFamily,
}: {
  families: readonly HeatedFamily[];
  onFamily: (id: MuscleFamilyId) => void;
}) {
  return (
    <div className="mt-[18px] grid grid-cols-[minmax(0,212fr)_minmax(0,134fr)] items-center gap-4">
      <BodyHeat families={families} onFamily={onFamily} />
      <ul>
        {families.map((family) => (
          <li key={family.id} className="border-t border-white/[0.06] first:border-t-0">
            <button
              type="button"
              onClick={() => onFamily(family.id)}
              className="flex h-[37px] w-full items-center gap-2 text-left text-[13.5px] text-[#c3c3cf] active:opacity-70"
            >
              <span
                aria-hidden
                className={cn(
                  "h-[11px] w-[11px] shrink-0 rounded-[4px]",
                  HEAT_BACKGROUND[family.heat],
                )}
              />
              <span className="min-w-0 flex-1 truncate">{family.name}</span>
              <span
                className={cn(
                  "shrink-0 font-card text-[21px] font-extrabold leading-none",
                  family.sets > 0 ? "text-foreground" : "text-[#6d6d7c]",
                )}
              >
                <Work family={family} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
