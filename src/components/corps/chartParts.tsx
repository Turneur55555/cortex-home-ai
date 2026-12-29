import { linePath, monthTicks, shortDate, type WeightPlot } from "@/components/corps/chartAxis";
import { formatWeightKg, splitAtGaps, type WeighIn } from "@/lib/fitness/weightLog";

export const GREY = "#a9a9b8";

/** À gauche les poids ; dessous le premier jour, les mois, aujourd'hui. */
export function Axes({ plot }: { plot: WeightPlot }) {
  const { left, right, dates, from, today, grid, x, y } = plot;
  return (
    <g fontSize={11} fill={GREY}>
      {grid.map((value) => (
        <g key={value}>
          <line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="rgba(255,255,255,.08)" />
          <text x={0} y={y(value) + 4}>
            {formatWeightKg(value)}
          </text>
        </g>
      ))}
      <text x={left} y={dates}>
        {shortDate(from)}
      </text>
      {monthTicks(from, today)
        .filter(({ date }) => x(date) > left + 54 && x(date) < right - 38)
        .map(({ date, label }) => (
          <text key={date} x={x(date)} y={dates} textAnchor="middle">
            {label}
          </text>
        ))}
      <text x={right} y={dates} textAnchor="middle">
        auj.
      </text>
    </g>
  );
}

/** Trait plein là où tu t'es pesé, pointillé sur les silences. */
export function MeasuredLine({
  plot,
  points,
}: {
  plot: Pick<WeightPlot, "x" | "y">;
  points: readonly WeighIn[];
}) {
  const { x, y } = plot;
  const path = linePath(x, y);
  const parts = splitAtGaps(points);
  return (
    <g
      fill="none"
      className="stroke-primary-glow"
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {parts.map((part, i) => (
        <g key={part[0].date}>
          {i > 0 && (
            <path
              d={path([parts[i - 1][parts[i - 1].length - 1], part[0]])}
              strokeWidth={1.6}
              strokeDasharray="3 5"
              opacity={0.7}
            />
          )}
          {part.length > 1 ? (
            <path d={path(part)} />
          ) : (
            <circle cx={x(part[0].date)} cy={y(part[0].weightKg)} r={1.2} />
          )}
        </g>
      ))}
    </g>
  );
}
