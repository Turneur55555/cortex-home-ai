import { useMemo, type CSSProperties } from "react";
import Model from "react-body-highlighter";
import type { Muscle } from "react-body-highlighter";
import { heatToLibData } from "@/lib/fitness/mapping/reactBodyHighlighter.map";
import type { BodyShot } from "@/lib/fitness/sessionHand";
import { cn } from "@/lib/utils";

const COLORS = ["var(--heat-1)", "var(--heat-2)", "var(--heat-3)", "var(--heat-4)"];
const SVG_STYLE = { width: "100%", height: "auto", display: "block" } as const;

/** Les mêmes chaleurs, dans une autre teinte : le violet des cours, le gris des séances jamais jouées. */
const TONES: Record<"gold" | "violet" | "ghost", CSSProperties | undefined> = {
  gold: undefined,
  violet: {
    "--heat-1": "#3f3670",
    "--heat-2": "#6b57b8",
    "--heat-3": "#8d7ad6",
    "--heat-4": "#b8a4ff",
  } as CSSProperties,
  ghost: {
    "--heat-0": "#1d1c24",
    "--heat-1": "#2c2b35",
    "--heat-2": "#45444f",
    "--heat-3": "#52515d",
    "--heat-4": "#5f5d6b",
  } as CSSProperties,
};

/** Le corps d'une séance, cadré sur le haut ou sur les jambes. Le nom dit la même chose : muet. */
export function BodyShotView({
  body,
  tone = "gold",
  className,
}: {
  body: BodyShot;
  tone?: keyof typeof TONES;
  className?: string;
}) {
  const data = useMemo(
    () =>
      heatToLibData((muscle) => body.heat.get(muscle) ?? 0).map((entry) => ({
        ...entry,
        muscles: entry.muscles as Muscle[],
      })),
    [body],
  );
  return (
    <span
      aria-hidden
      style={TONES[tone]}
      className={cn("soft-body pointer-events-none block overflow-hidden", className)}
    >
      <span className={cn("block", body.crop === "lower" && "-mt-[88%]")}>
        <Model
          type={body.view}
          data={data}
          bodyColor="var(--heat-0)"
          highlightedColors={COLORS}
          svgStyle={SVG_STYLE}
        />
      </span>
    </span>
  );
}
