import {
  PLAYER_GROUPS,
  PLAYER_GROUP_CODES,
  type PlayerGroup,
  type PlayerStat,
} from "@/lib/fitness/rpg/playerCard";

/** Échelle d'AFFICHAGE du radar (pas une donnée) : resserrée pour que la forme parle. */
const MIN = 30;
const MAX = 95;

/**
 * Le radar hexagonal de la carte : les 6 stats d'aujourd'hui (plein) et leur fantôme d'il y a
 * 30 jours (pointillé). Les sommets qui ont monté sont signalés, avec leur gain.
 */
export function PlayerRadar({
  stats,
  stroke,
  fill,
  size = 204,
}: {
  stats: Record<PlayerGroup, PlayerStat>;
  stroke: string;
  fill: string;
  size?: number;
}) {
  const cx = size / 2;
  const cy = size / 2 - 6;
  const R = size * 0.3;
  const ang = (i: number) => ((-90 + i * 60) * Math.PI) / 180;
  const pt = (i: number, v: number): [number, number] => {
    const r = (R * (v - MIN)) / (MAX - MIN);
    return [cx + r * Math.cos(ang(i)), cy + r * Math.sin(ang(i))];
  };
  const poly = (vals: number[]) =>
    vals
      .map((v, i) =>
        pt(i, v)
          .map((n) => n.toFixed(1))
          .join(","),
      )
      .join(" ");
  const now = PLAYER_GROUPS.map((g) => stats[g].value);
  const before = PLAYER_GROUPS.map((g) => stats[g].value30);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      height={size}
      role="img"
      aria-label={`Radar des stats : ${PLAYER_GROUPS.map((g) => `${PLAYER_GROUP_CODES[g]} ${stats[g].value}`).join(", ")}`}
    >
      {[40, 50, 60, 70, 80, 90].map((v) => (
        <polygon
          key={v}
          points={poly(Array(6).fill(v))}
          fill="none"
          stroke={`rgba(255,255,255,${v === 90 ? 0.14 : 0.06})`}
        />
      ))}
      {PLAYER_GROUPS.map((_, i) => {
        const [x, y] = pt(i, MAX);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(255,255,255,0.06)" />;
      })}
      <polygon
        points={poly(before)}
        fill="none"
        stroke="rgba(214,208,230,0.55)"
        strokeWidth={1.2}
        strokeDasharray="3 3"
      />
      <polygon
        points={poly(now)}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      {PLAYER_GROUPS.map((g, i) => {
        const up = stats[g].value - stats[g].value30;
        const [x, y] = pt(i, stats[g].value);
        const [lx, ly] = pt(i, i === 0 || i === 3 ? 109 : 112);
        return (
          <g key={g}>
            <circle cx={x} cy={y} r={up > 0 ? 3.2 : 2.2} fill={up > 0 ? "#34d399" : stroke} />
            <text
              x={lx}
              y={ly + 4}
              textAnchor="middle"
              className="font-card"
              fontSize={13}
              fontWeight={700}
              letterSpacing=".04em"
              fill={stroke}
            >
              {PLAYER_GROUP_CODES[g]} <tspan fill="#fff">{stats[g].value}</tspan>
              {up > 0 && (
                <tspan fill="#34d399" fontSize={10}>
                  {" "}
                  ▲{up}
                </tspan>
              )}
            </text>
          </g>
        );
      })}
      <g fontSize={9.5} fill="rgba(214,208,230,0.75)">
        <line
          x1={size / 2 - 62}
          y1={size - 6}
          x2={size / 2 - 48}
          y2={size - 6}
          stroke={stroke}
          strokeWidth={1.8}
        />
        <text x={size / 2 - 44} y={size - 3}>
          aujourd'hui
        </text>
        <line
          x1={size / 2 + 16}
          y1={size - 6}
          x2={size / 2 + 30}
          y2={size - 6}
          stroke="rgba(214,208,230,.6)"
          strokeDasharray="3 3"
        />
        <text x={size / 2 + 34} y={size - 3}>
          il y a 30 j
        </text>
      </g>
    </svg>
  );
}
