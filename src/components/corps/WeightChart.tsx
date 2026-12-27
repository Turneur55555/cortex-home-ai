import { dayTime, linePath, longDate, monthTicks } from "@/components/corps/chartAxis";
import {
  formatWeightKg as kg,
  silenceDays,
  splitAtGaps,
  type WeighIn,
} from "@/lib/fitness/weightLog";

const W = 326;
const H = 150;
const LEFT = 30;
const RIGHT = 318;
const TOP = 10;
const BOTTOM = 122;

/** La courbe du poids : trait plein là où tu t'es pesé, pointillé sur les longs silences. */
export function WeightChart({ points, today }: { points: WeighIn[]; today: string }) {
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const values = points.map((point) => point.weightKg);
  const low = Math.floor((Math.min(...values) - 2) / 5) * 5;
  const high = Math.ceil((Math.max(...values) + 1) / 5) * 5;
  const start = dayTime(first.date);
  const end = Math.max(dayTime(today), start + 1);
  const x = (ymd: string) => LEFT + ((dayTime(ymd) - start) / (end - start)) * (RIGHT - LEFT);
  const y = (value: number) => BOTTOM - ((value - low) / (high - low)) * (BOTTOM - TOP);
  const path = linePath(x, y);

  const parts = splitAtGaps(points);
  const step = high - low > 25 ? 10 : 5;
  const grid = [];
  for (let value = low + step; value <= high; value += step) grid.push(value);
  const lightest = points.reduce((min, point) => (point.weightKg <= min.weightKg ? point : min));
  const silence = silenceDays(points, today);
  const silenceX = Math.max(LEFT + 34, Math.min(RIGHT - 34, (x(last.date) + x(today)) / 2));
  const labelX = Math.max(LEFT + 44, Math.min(RIGHT - 44, x(lightest.date)));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="mt-2.5 block w-full"
      role="img"
      aria-label={`Ton poids depuis le ${longDate(first.date)} : de ${kg(first.weightKg)} à ${kg(last.weightKg)} kg, au plus bas ${kg(lightest.weightKg)} kg le ${longDate(lightest.date)}`}
    >
      {grid.map((value) => (
        <g key={value}>
          <line x1={LEFT} x2={RIGHT} y1={y(value)} y2={y(value)} stroke="rgba(255,255,255,.08)" />
          <text x={0} y={y(value) + 4} fontSize={11} fill="#a9a9b8">
            {value}
          </text>
        </g>
      ))}
      {monthTicks(first.date, today).map((tick) => (
        <text
          key={tick.date}
          x={x(tick.date)}
          y={H - 8}
          fontSize={11}
          fill="#a9a9b8"
          textAnchor="middle"
        >
          {tick.label}
        </text>
      ))}
      {silence !== null && (
        <g className="fill-primary-bright" textAnchor="middle">
          <rect
            x={x(last.date)}
            y={TOP}
            width={x(today) - x(last.date)}
            height={BOTTOM - TOP}
            opacity={0.12}
          />
          <text x={silenceX} y={TOP + 16} fontSize={11} fontWeight={700}>
            {silence} jours
          </text>
          <text x={silenceX} y={TOP + 30} fontSize={11}>
            sans pesée
          </text>
        </g>
      )}
      <g
        fill="none"
        className="stroke-primary-glow"
        strokeWidth={2.4}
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
            <path d={path(part)} />
          </g>
        ))}
      </g>
      {lightest.date !== last.date && (
        <g>
          <circle
            cx={x(lightest.date)}
            cy={y(lightest.weightKg)}
            r={4}
            className="fill-primary-glow"
          />
          <text
            x={labelX}
            y={y(lightest.weightKg) + 17}
            fontSize={11.5}
            fontWeight={700}
            fill="#fff"
            textAnchor="middle"
          >
            {kg(lightest.weightKg)} le {longDate(lightest.date)}
          </text>
        </g>
      )}
      <circle cx={x(last.date)} cy={y(last.weightKg)} r={4.5} fill="#fff" />
    </svg>
  );
}
