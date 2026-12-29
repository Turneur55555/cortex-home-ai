import type { ReactNode } from "react";
import Model from "react-body-highlighter";

/** Les mains et les pieds, que la librairie ne dessine pas. Repère de la silhouette : 100 × 200. */
const EXTREMITIES = [
  "20.2,196.8 28.4,196.8 30.2,200.2 28,203.8 17.6,203.8 17.2,200.6",
  "79.8,196.8 71.6,196.8 69.8,200.2 72,203.8 82.4,203.8 82.8,200.6",
  "0.4,101.6 6.6,102.6 7.4,107.6 4.2,112.6 -0.8,111.4 -1.8,105.4",
  "99.6,101.6 93.4,102.6 92.6,107.6 95.8,112.6 100.8,111.4 101.8,105.4",
];

/**
 * Le corps en or, face à toi. Il prend la largeur de son cadre et fait le double en hauteur ; ce qu'on
 * lui pose dessus (`children`) se dessine dans son repère. `id` nomme son dégradé, unique dans la page.
 */
export function GoldBody({ id, children }: { id: string; children?: ReactNode }) {
  const gold = `url(#${id})`;
  // Un trait de la même couleur adoucit les angles de chaque muscle.
  const paint = { fill: gold, stroke: gold, strokeWidth: 1.1, strokeLinejoin: "round" } as const;
  return (
    <div aria-hidden className="pointer-events-none relative aspect-[1/2] w-full">
      <Model bodyColor={gold} svgStyle={{ ...paint, display: "block" }} />
      <svg viewBox="0 0 100 200" className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="30" y1="0" x2="66" y2="205">
            <stop offset="0" stopColor="#ffe98a" />
            <stop offset="0.22" stopColor="#e8bb35" />
            <stop offset="0.55" stopColor="#9a6a12" />
            <stop offset="1" stopColor="#4a340d" />
          </linearGradient>
        </defs>
        <g {...paint}>
          {EXTREMITIES.map((points) => (
            <polygon key={points} points={points} />
          ))}
        </g>
        {children}
      </svg>
    </div>
  );
}
