import { linePath, longDate, weightPlot } from "@/components/corps/chartAxis";
import { Axes, GREY, MeasuredLine } from "@/components/corps/chartParts";
import type { Cap } from "@/lib/fitness/goalCap";
import { formatWeightKg } from "@/lib/fitness/weightLog";

const W = 326;
const H = 126;
const FRAME = { left: 30, right: 276, top: 10, bottom: 98, dates: H - 6 };
const { left: LEFT, right: RIGHT } = FRAME;
/** Deux libellés de 14 pixels se lisent à partir de cet écart. */
const LABEL_GAP = 17;
/** Largeur de « 47 jours sans pesée » : en dessous, le silence se voit mais ne s'écrit pas. */
const SILENCE_LABEL = 104;

/** Le chemin prévu (gris, pointillé) et le chemin réel (or), depuis le premier jour de l'objectif. */
export function CapChart({ cap, today }: { cap: Cap; today: string }) {
  const { planned, real, silence, startDate } = cap;
  const points = [...(planned?.path ?? []), ...(real?.path ?? [])];
  if (points.length < 2 || startDate >= today) return null;

  const weights = points.map((point) => point.weightKg);
  const plot = weightPlot(FRAME, weights, startDate, today);
  const { x, y } = plot;
  const last = real?.path.at(-1);
  const goal = planned?.path.at(-1);

  // Les deux arrivées se suivent parfois de près : on écarte leurs libellés, jamais les points.
  const lastX = last ? x(last.date) : 0;
  const lastY = last ? y(last.weightKg) : 0;
  const goalY = goal ? y(goal.weightKg) : 0;
  const sideBySide = last && goal && RIGHT - lastX < 40;
  const push = sideBySide ? Math.max(0, LABEL_GAP - Math.abs(lastY - goalY)) / 2 : 0;
  const up = lastY <= goalY ? -push : push;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="mt-3 block w-full"
      role="img"
      aria-label={[
        `Depuis le ${longDate(startDate)}, départ à ${formatWeightKg(points[0].weightKg)} kg`,
        goal && `prévu aujourd'hui : ${formatWeightKg(goal.weightKg)} kg`,
        last && `ta balance : ${formatWeightKg(last.weightKg)} kg`,
      ]
        .filter(Boolean)
        .join(", ")}
    >
      <Axes plot={plot} />
      {silence && real && <SilenceLabel cap={cap} x={x} y={y} />}

      {planned && goal && (
        <g fill="none" stroke={GREY} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d={linePath(x, y)(planned.path)} strokeDasharray="2 5" />
          <circle cx={x(goal.date)} cy={goalY} r={4} className="fill-[#121118]" />
        </g>
      )}
      {last && (
        <>
          <MeasuredLine plot={plot} points={real!.path} />
          <circle cx={LEFT} cy={y(points[0].weightKg)} r={4} className="fill-primary-glow" />
          <circle cx={lastX} cy={lastY} r={4.5} fill="#fff" />
        </>
      )}

      <g fontSize={14}>
        {last && (
          <text x={lastX + 11} y={lastY + up + 5} fontWeight={800} fill="#fff">
            {formatWeightKg(last.weightKg)}
          </text>
        )}
        {goal && (
          <text x={RIGHT + 11} y={goalY - up + 5} fontWeight={700} fill={GREY}>
            {formatWeightKg(goal.weightKg)}
          </text>
        )}
      </g>
    </svg>
  );
}

/** « 47 jours sans pesée », du côté du trait où le prévu ne passe pas. */
function SilenceLabel({
  cap: { silence, real, planned },
  x,
  y,
}: {
  cap: Cap;
  x: (ymd: string) => number;
  y: (kg: number) => number;
}) {
  const from = real!.path.find(({ date }) => date === silence!.from)!;
  const to = real!.path.find(({ date }) => date === silence!.to)!;
  const width = x(to.date) - x(from.date);
  if (width < SILENCE_LABEL) return null;

  const middle = (x(from.date) + x(to.date)) / 2;
  const height = (y(from.weightKg) + y(to.weightKg)) / 2;
  const plannedEnd = planned?.path.at(-1);
  const above = !plannedEnd || y(to.weightKg) <= y(plannedEnd.weightKg);
  // Un trait en pente rattrape le bout du texte : plus il monte, plus on s'en écarte.
  const slope = Math.abs(y(to.weightKg) - y(from.weightKg)) / width;
  const offset = 8 + slope * (SILENCE_LABEL / 2);
  return (
    <text
      x={middle}
      y={above ? height - offset : height + offset + 8}
      textAnchor="middle"
      fontSize={11}
      fill={GREY}
      // Un repère de poids passe parfois derrière : le contour, couleur de la carte, l'efface.
      paintOrder="stroke"
      strokeWidth={5}
      className="stroke-[#121118]"
    >
      {silence!.days} jours sans pesée
    </text>
  );
}
