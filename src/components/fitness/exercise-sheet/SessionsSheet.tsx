import { useState } from "react";
import { ArrowDown, ArrowUp, Equal, Share2, TrendingUp } from "lucide-react";
import { weightPlot } from "@/components/corps/chartAxis";
import { Axes } from "@/components/corps/chartParts";
import { DragSheet } from "@/components/shared/DragSheet";
import { PLAIN_CARD, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import type { ExerciseSession } from "@/hooks/useExercisePast";
import type { ComparisonReport, Trend } from "@/lib/fitness/analysis";
import type { ExerciseBest } from "@/lib/fitness/exerciseBest";
import {
  curveFacts,
  curveOf,
  CURVES,
  curvesFor,
  type CurveId,
  type CurvePoint,
} from "@/lib/fitness/exerciseCurves";
import { dayMonth, formatWeight } from "@/lib/fitness/pilot";
import { bestEstimated1RM, setsTonnage } from "@/lib/fitness/sets";
import { describeSession, sinceLabel, type Stairs } from "@/lib/fitness/stairs";
import { formatTonnage } from "@/lib/fitness/strength";
import { formatClock } from "@/lib/fitness/timedSets";
import { cn } from "@/lib/utils";

const TRENDS: Record<Trend, { icon: typeof ArrowUp; tone: string }> = {
  up: { icon: ArrowUp, tone: "text-emerald-400" },
  down: { icon: ArrowDown, tone: "text-destructive" },
  flat: { icon: Equal, tone: "text-[#a9a9b8]" },
  none: { icon: Equal, tone: "text-transparent" },
};

/** « lundi 28 décembre », avec l'année quand ce n'est pas celle-ci. */
function dayLabel(date: string, today: string): string {
  const day = new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long" });
  const year = date.slice(0, 4);
  return `${day} ${dayMonth(date)}${year === today.slice(0, 4) ? "" : ` ${year}`}`;
}

/** « Tes séances » : le record, la courbe, ce qui a changé depuis la fois d'avant, puis chaque séance. */
export function SessionsSheet({
  open,
  sessions,
  stairs,
  marks,
  comparison,
  today,
  onShare,
  onClose,
}: {
  open: boolean;
  /** De la plus ancienne à la plus récente. */
  sessions: readonly ExerciseSession[];
  stairs: Stairs;
  marks: ExerciseBest;
  comparison: ComparisonReport | null;
  today: string;
  onShare: () => void;
  onClose: () => void;
}) {
  const { weight, reps, seconds, oneRM } = marks;
  return (
    <DragSheet
      above
      open={open}
      title="Tes séances"
      subtitle={`${sessions.length} depuis ${sinceLabel(sessions[0].date, today)}`}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3 pb-4">
        <section aria-label="Ton record" className={PLAIN_CARD}>
          <h3 className="text-[15px] font-bold">Ton record</h3>
          <div className="mt-1 flex items-end justify-between gap-3">
            <p className="font-card text-[38px] font-extrabold leading-[40px] text-primary-glow">
              {weight > 0 && `${formatWeight(weight)} kg × `}
              {seconds > 0 ? formatClock(seconds) : reps}
              {weight === 0 && seconds === 0 && (
                <span className="font-sans text-[15px] font-semibold"> reps</span>
              )}
            </p>
            {weight > 0 && (
              <button
                type="button"
                onClick={onShare}
                className={cn(SOFT_BUTTON, "shrink-0 gap-1.5")}
              >
                <Share2 aria-hidden className="h-4 w-4" />
                Partager
              </button>
            )}
          </div>
          {oneRM > 0 && seconds === 0 && (
            <p className={cn(SOFT_TEXT, "mt-1")}>
              Ton max estimé sur une rép : {formatWeight(Math.round(oneRM))} kg
            </p>
          )}
        </section>

        <Curves sessions={sessions} stairs={stairs} today={today} />

        {comparison && comparison.metrics.some(({ previous }) => previous !== null) && (
          <section aria-label="Depuis la fois d'avant" className={PLAIN_CARD}>
            <h3 className="text-[15px] font-bold">Depuis la fois d'avant</h3>
            <dl className="mt-2.5 grid grid-cols-2 gap-x-5 gap-y-2.5">
              {comparison.metrics.map(({ key, label, current, deltaPct, trend }) => {
                const { icon: Icon, tone } = TRENDS[trend];
                return (
                  <div key={key}>
                    <dt className="text-[12.5px] text-[#a9a9b8]">{label}</dt>
                    <dd className="flex items-center gap-1.5 text-[15px] font-bold">
                      {current === null ? "–" : formatWeight(current)}
                      <span className={cn("flex items-center text-[12.5px]", tone)}>
                        <Icon aria-hidden className="h-3.5 w-3.5" strokeWidth={2.6} />
                        {deltaPct ? `${formatWeight(Math.abs(deltaPct))} %` : ""}
                      </span>
                    </dd>
                  </div>
                );
              })}
            </dl>
            {comparison.prsBroken.length > 0 && (
              <p className="mt-2.5 text-[13px] font-semibold text-primary-glow">
                Records battus. {comparison.prsBroken.join(", ")}
              </p>
            )}
          </section>
        )}

        <ol
          aria-label="Chaque séance"
          className={cn(PLAIN_CARD, "divide-y divide-white/[0.07] py-1")}
        >
          {[...sessions].reverse().map(({ workoutId, date, sets }) => {
            const max = bestEstimated1RM(sets);
            const tonnage = setsTonnage(sets);
            const isTimed = sets.some((set) => set.duration_seconds);
            return (
              <li key={workoutId} className="py-3">
                <p className="flex items-center justify-between gap-3 text-[12.5px] text-[#a9a9b8]">
                  {dayLabel(date, today)}
                  {stairs.gainedOn.includes(date) && (
                    <span className="flex items-center gap-1 font-bold text-primary-glow">
                      <TrendingUp aria-hidden className="h-3.5 w-3.5" strokeWidth={2.6} />
                      Marche gagnée
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-[15.5px] font-bold">{describeSession(sets)}</p>
                {tonnage > 0 && !isTimed && (
                  <p className="text-[12.5px] text-[#a9a9b8]">
                    {formatTonnage(tonnage)} soulevés
                    {max !== null && `, 1RM estimé ${formatWeight(Math.round(max))} kg`}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </DragSheet>
  );
}

const FRAME = { left: 34, right: 286, top: 12, bottom: 112, dates: 130 };

function Curves({
  sessions,
  stairs,
  today,
}: {
  sessions: readonly ExerciseSession[];
  stairs: Stairs;
  today: string;
}) {
  const ids = curvesFor(stairs.kind, sessions);
  const [chosen, setChosen] = useState<CurveId>(ids[0]);
  const id = ids.includes(chosen) ? chosen : ids[0];
  const { label, unit } = CURVES[id];
  const points = curveOf(id, sessions);
  if (points.length < 2 || points[0].date >= today) return null;
  const { average, change } = curveFacts(points, today);
  return (
    <section aria-label="Ta courbe" className={PLAIN_CARD}>
      {ids.length > 1 && (
        <div className="flex gap-1 rounded-2xl bg-white/[0.07] p-1">
          {ids.map((curve) => (
            <button
              key={curve}
              type="button"
              aria-pressed={curve === id}
              onClick={() => setChosen(curve)}
              className={cn(
                "h-10 flex-1 rounded-xl text-[14px] font-semibold",
                curve === id ? "bg-foreground text-background" : "text-[#c3c3cf]",
              )}
            >
              {CURVES[curve].label}
            </button>
          ))}
        </div>
      )}
      <CurveChart points={points} today={today} label={`${label}, en ${unit}`} />
      <p className={cn(SOFT_TEXT, "mt-1 text-center")}>
        {average !== null &&
          `En moyenne sur 30 jours : ${formatWeight(Math.round(average * 10) / 10)} ${unit}. `}
        {change !== null &&
          change !== 0 &&
          `${change > 0 ? "+" : "−"}${Math.abs(change)} % en tout.`}
      </p>
    </section>
  );
}

function CurveChart({
  points,
  today,
  label,
}: {
  points: readonly CurvePoint[];
  today: string;
  label: string;
}) {
  const plot = weightPlot(
    FRAME,
    points.map(({ value }) => value),
    points[0].date,
    today,
  );
  const { x, y } = plot;
  const last = points[points.length - 1];
  const at = ({ date, value }: CurvePoint) => `${x(date).toFixed(1)} ${y(value).toFixed(1)}`;
  return (
    <svg
      viewBox="0 0 326 134"
      role="img"
      aria-label={`${label} : ${formatWeight(points[0].value)} au départ, ${formatWeight(last.value)} aujourd'hui`}
      className="mt-3 block w-full"
    >
      <Axes plot={plot} />
      <path
        d={`M${points.map(at).join("L")}`}
        fill="none"
        className="stroke-primary-glow"
        strokeWidth={2.4}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={x(last.date)} cy={y(last.value)} r={4.5} fill="#fff" />
      <text x={x(last.date) + 10} y={y(last.value) + 5} fontSize={14} fontWeight={800} fill="#fff">
        {formatWeight(last.value)}
      </text>
    </svg>
  );
}
