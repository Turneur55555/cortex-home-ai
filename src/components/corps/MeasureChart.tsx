import { longDate, weightPlot } from "@/components/corps/chartAxis";
import { Axes, GREY, MeasuredLine } from "@/components/corps/chartParts";
import {
  formatWeightKg as format,
  silenceDays,
  splitAtGaps,
  type DatedValue,
} from "@/lib/fitness/weightLog";

const W = 326;
const H = 150;
const FRAME = { left: 30, right: 312, top: 10, bottom: 122, dates: H - 8 };
const { left: LEFT, right: RIGHT, top: TOP, bottom: BOTTOM } = FRAME;

/** La courbe d'une mesure (poids, tour, masse grasse), chaque valeur à sa date. */
export function MeasureChart({
  name,
  unit,
  values,
  today,
}: {
  /** « Ton poids », « Taille » : ce qu'annonce un lecteur d'écran. */
  name: string;
  unit: string;
  values: readonly DatedValue[];
  today: string;
}) {
  if (values.length < 2) return null;
  // Les repères de `chartAxis.ts` parlent en kilos ; l'unité ne change rien au tracé.
  const points = values.map(({ date, value }) => ({ date, weightKg: value }));
  const first = points[0];
  const last = points[points.length - 1];
  const weights = points.map((point) => point.weightKg);
  const plot = weightPlot(FRAME, weights, first.date, last.date > today ? last.date : today);
  const { x, y } = plot;
  const lowest = points.reduce((min, point) => (point.weightKg <= min.weightKg ? point : min));
  // Le libellé du plus bas s'écrit sous la courbe : aucun repère ne doit le traverser.
  const grid = plot.grid.filter((value) => value >= lowest.weightKg);
  const labelX = Math.max(LEFT + 44, Math.min(RIGHT - 44, x(lowest.date)));
  const silence = silenceDays(points, today);
  const silenceX = Math.max(LEFT + 34, Math.min(RIGHT - 34, (x(last.date) + RIGHT) / 2));

  return (
    <>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-2.5 block w-full"
        role="img"
        aria-label={`${name} depuis le ${longDate(first.date)} : de ${format(first.weightKg)} à ${format(last.weightKg)} ${unit}, au plus bas ${format(lowest.weightKg)} ${unit} le ${longDate(lowest.date)}`}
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
              sans mesure
            </text>
          </g>
        )}
        <MeasuredLine plot={plot} points={points} />
        {lowest.date !== last.date && (
          <g>
            <circle
              cx={x(lowest.date)}
              cy={y(lowest.weightKg)}
              r={4}
              className="fill-primary-glow"
            />
            <text
              x={labelX}
              y={y(lowest.weightKg) + 17}
              fontSize={11.5}
              fontWeight={700}
              fill="#fff"
              textAnchor="middle"
            >
              {format(lowest.weightKg)} le {longDate(lowest.date)}
            </text>
          </g>
        )}
        <circle cx={x(last.date)} cy={y(last.weightKg)} r={4.5} fill="#fff" />
      </svg>
      {splitAtGaps(points).length > 1 && (
        <p className="mt-1.5 text-[11px]" style={{ color: GREY }}>
          En pointillé : deux semaines ou plus sans mesure.
        </p>
      )}
    </>
  );
}
