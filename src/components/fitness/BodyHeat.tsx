import { useMemo } from "react";
import Model from "react-body-highlighter";
import type { IMuscleStats, Muscle } from "react-body-highlighter";
import { MUSCLE_FAMILIES, type MuscleFamilyId } from "@/lib/fitness/chronicles";
import { heatToLibData, LIB_SLUG_TO_MUSCLE } from "@/lib/fitness/mapping/reactBodyHighlighter.map";
import type { HeatedFamily } from "@/lib/fitness/weekBoard";

const COLORS = ["var(--heat-1)", "var(--heat-2)", "var(--heat-3)", "var(--heat-4)"];
const SVG_STYLE = { width: "100%", height: "auto", display: "block" } as const;

const familyOf = (muscle: string | undefined) =>
  MUSCLE_FAMILIES.find((family) => (family.muscles as readonly string[]).includes(muscle ?? ""));

/**
 * Le corps de face et de dos, chaque famille à la chaleur de son travail (`weekBoard.ts`). La liste à
 * côté dit la même chose en chiffres : le dessin est donc muet pour un lecteur d'écran.
 */
export function BodyHeat({
  families,
  onFamily,
}: {
  families: readonly HeatedFamily[];
  onFamily?: (id: MuscleFamilyId) => void;
}) {
  const data = useMemo(() => {
    const heat = new Map(families.map((family) => [family.id, family.heat]));
    return heatToLibData((muscle) => heat.get(familyOf(muscle)!.id) ?? 0).map((entry) => ({
      ...entry,
      muscles: entry.muscles as Muscle[],
    }));
  }, [families]);

  const open = ({ muscle }: IMuscleStats) => {
    const family = familyOf(LIB_SLUG_TO_MUSCLE[muscle]);
    if (family) onFamily?.(family.id);
  };

  return (
    <div aria-hidden className="soft-body grid grid-cols-2 gap-2">
      {(["anterior", "posterior"] as const).map((type) => (
        <Model
          key={type}
          type={type}
          data={data}
          bodyColor="var(--heat-0)"
          highlightedColors={COLORS}
          svgStyle={SVG_STYLE}
          onClick={open}
        />
      ))}
    </div>
  );
}
