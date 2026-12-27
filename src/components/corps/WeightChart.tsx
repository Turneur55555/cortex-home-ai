import { longDate, weightPlot } from "@/components/corps/chartAxis";
import { Axes, GREY, MeasuredLine } from "@/components/corps/chartParts";
import {
  formatWeightKg as kg,
  silenceDays,
  splitAtGaps,
  type WeighIn,
} from "@/lib/fitness/weightLog";

const W = 326;
const H = 150;
const FRAME = { left: 30, right: 312, top: 10, bottom: 122, dates: H - 8 };
const { left: LEFT, right: RIGHT, top: TOP, bottom: BOTTOM } = FRAME;

/** La courbe du poids, chaque pesée à sa date. */
export function WeightChart({ points, today }: { points: WeighIn[]; today: string }) {
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const weights = points.map((point) => point.weightKg);
  const plot = weightPlot(FRAME, weights, first.date, last.date > today ? last.date : today);
  const { x, y } = plot;
  const lightest = points.reduce((min, point) => (point.weightKg <= min.weightKg ? point : min));
  // Le libellé du plus bas s'écrit sous la courbe : aucun repère ne doit le traverser.
  const grid = plot.grid.filter((value) => value >= lightest.weightKg);
  const labelX = Math.max(LEFT + 44, Math.min(RIGHT - 44, x(lightest.date)));
  const silence = silenceDays(points, today);
  const silenceX = Math.max(LEFT + 34, Math.min(RIGHT - 34, (x(last.date) + RIGHT) / 2));

  return (
    <>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-2.5 block w-full"
        role="img"
        aria-label={`Ton poids depuis le ${longDate(first.date)} : de ${kg(first.weightKg)} à ${kg(last.weightKg)} kg, au plus bas ${kg(lightest.weightKg)} kg le ${longDate(lightest.date)}`}
      >
        <Axes plot={{ ...plot, grid }} />
        {silence !== null && (
          <g className="fill-primary-bright" textAnchor="middle" fontSize={11}>
            <rect
              x={x(last.date)}
              y={TOP}
              width={RIGHT - x(last.date)}
              height={BOTTOM - TOP}
              opacity={0.12}
            />
            <text x={silenceX} y={TOP + 16} fontWeight={700}>
              {silence} jours
            </text>
            <text x={silenceX} y={TOP + 30}>
              sans pesée
            </text>
          </g>
        )}
        <MeasuredLine plot={plot} points={points} />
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
      {splitAtGaps(points).length > 1 && (
        <p className="mt-1.5 text-[11px]" style={{ color: GREY }}>
          En pointillé : deux semaines ou plus sans pesée.
        </p>
      )}
    </>
  );
}
