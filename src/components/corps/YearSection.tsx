import { useMemo, useState, type PointerEvent } from "react";
import { dayTime, longDate, monthLong, monthTicks, shortDate } from "@/components/corps/chartAxis";
import { MeasuredLine } from "@/components/corps/chartParts";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import { addDaysYMD } from "@/lib/dates";
import type { YearStory } from "@/lib/fitness/bodyBoard";
import { formatSignedKg, formatWeightKg, type WeighIn } from "@/lib/fitness/weightLog";

/** « Ton année » : ce que tu as perdu ou pris, ce qui s'est retourné depuis, et la courbe. */
export function YearSection({
  year,
  targetWeightKg,
  isPlateau,
  today,
}: {
  year: YearStory | null;
  targetWeightKg: number | null;
  isPlateau: boolean;
  today: string;
}) {
  return (
    <section aria-labelledby="ton-annee" className="mt-8">
      <h2 id="ton-annee" className="text-[19px] font-extrabold tracking-tight">
        Ton année
      </h2>
      {year ? (
        <>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Figure
              value={`${formatSignedKg(year.changeKg)} kg`}
              label={`depuis ${monthLong(year.points[0].date)}`}
            />
            {year.turn && (
              <Figure
                gold
                value={`${formatSignedKg(year.turn.changeKg)} kg`}
                label={`${year.turn.changeKg > 0 ? "repris" : "reperdus"} depuis ${monthLong(year.turn.date)}`}
              />
            )}
          </div>
          <YearChart year={year} targetWeightKg={targetWeightKg} today={today} />
          {isPlateau && (
            <p className={`mt-2 ${SOFT_TEXT}`}>
              Ton poids n'a presque pas bougé depuis trois semaines.
            </p>
          )}
        </>
      ) : (
        <p className={`mt-2 ${SOFT_TEXT}`}>Deux pesées suffisent pour tracer ta courbe.</p>
      )}
    </section>
  );
}

function Figure({ value, label, gold = false }: { value: string; label: string; gold?: boolean }) {
  return (
    <p>
      <span
        className={`block whitespace-nowrap font-card text-[44px] font-extrabold leading-[0.95] ${gold ? "text-primary-glow" : ""}`}
      >
        {value}
      </span>
      <span className="mt-1 block text-[13px] text-[#a3a3b3]">{label}</span>
    </p>
  );
}

const W = 402;
const H = 182;
const LEFT = 20;
const RIGHT = 362;
const TOP = 32;
const BOTTOM = 152;
/** Deux libellés plus proches que ça se chevauchent. */
const LABEL_GAP = 44;
/** Sous un point : de quoi loger le chiffre. */
const LABEL_DROP = 21;

/** La courbe de l'année, avec le poids visé en ligne de fond. On y pose le doigt pour lire un jour. */
function YearChart({
  year: { points, turn },
  targetWeightKg,
  today,
}: {
  year: YearStory;
  targetWeightKg: number | null;
  today: string;
}) {
  const [picked, setPicked] = useState<WeighIn | null>(null);
  const first = points[0];
  const last = points[points.length - 1];
  const { x, y } = useMemo(() => {
    const weights = points.map(({ weightKg }) => weightKg);
    const low = Math.min(...weights, targetWeightKg ?? Infinity) - 1.5;
    const high = Math.max(...weights, targetWeightKg ?? -Infinity);
    const start = dayTime(points[0].date);
    const span = Math.max(1, dayTime(today) - start);
    return {
      x: (date: string) => LEFT + ((dayTime(date) - start) / span) * (RIGHT - LEFT),
      y: (kg: number) => BOTTOM - ((kg - low) / Math.max(0.1, high - low)) * (BOTTOM - TOP),
    };
  }, [points, targetWeightKg, today]);

  const read = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const at = ((event.clientX - rect.left) / rect.width) * W;
    setPicked(
      points.reduce((best, point) =>
        Math.abs(x(point.date) - at) < Math.abs(x(best.date) - at) ? point : best,
      ),
    );
  };

  const showsTurn =
    turn && x(turn.date) - LEFT > LABEL_GAP && x(last.date) - x(turn.date) > LABEL_GAP;
  /** Le chiffre du creux passe sous la ligne visée quand elle le traverserait. */
  const under = (weightKg: number) => {
    const goalY = targetWeightKg === null ? 0 : y(targetWeightKg);
    const drop = y(weightKg) + LABEL_DROP;
    return goalY > y(weightKg) && goalY < drop + 4 ? goalY + 19 : drop;
  };
  const marks: Array<{ point: WeighIn; anchor: "start" | "middle" | "end"; below?: boolean }> = [
    { point: first, anchor: "start" },
    ...(showsTurn ? [{ point: turn, anchor: "middle" as const, below: turn.changeKg > 0 }] : []),
    ...(x(last.date) - LEFT > LABEL_GAP ? [{ point: last, anchor: "middle" as const }] : []),
  ];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Ton poids depuis le ${longDate(first.date)} : de ${formatWeightKg(first.weightKg)} à ${formatWeightKg(last.weightKg)} kg${turn ? `, en passant par ${formatWeightKg(turn.weightKg)} kg le ${longDate(turn.date)}` : ""}`}
      onPointerDown={read}
      onPointerMove={(event) => event.buttons > 0 && read(event)}
      className="-mx-5 mt-1 block w-[calc(100%+2.5rem)] touch-pan-y select-none"
    >
      {targetWeightKg !== null && (
        <g>
          <line
            x1={LEFT}
            x2={W - LEFT}
            y1={y(targetWeightKg)}
            y2={y(targetWeightKg)}
            stroke="#c3c3cf"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <text x={LEFT} y={y(targetWeightKg) - 7} fontSize="11" fontWeight="700" fill="#fff">
            {formatWeightKg(targetWeightKg)} visé
          </text>
        </g>
      )}
      <MeasuredLine plot={{ x, y }} points={points} />
      {marks.map(({ point, anchor, below }) => (
        <g key={point.date}>
          <circle
            cx={x(point.date)}
            cy={y(point.weightKg)}
            r="4.5"
            stroke="#05050a"
            strokeWidth="2"
            className={point === last ? "fill-white" : "fill-primary-glow"}
          />
          {!picked && (
            <text
              x={x(point.date)}
              y={below ? under(point.weightKg) : y(point.weightKg) - 11}
              textAnchor={anchor}
              className="fill-white font-card text-[17px] font-extrabold"
            >
              {formatWeightKg(point.weightKg)}
            </text>
          )}
        </g>
      ))}
      {picked && <Reading point={picked} x={x(picked.date)} y={y(picked.weightKg)} />}
      <g fontSize="11" fontWeight="500" fill="#8f8f9e" textAnchor="middle">
        {monthTicks(addDaysYMD(first.date, 14), today).map(({ date, label }) => (
          <text key={date} x={x(date)} y={H - 6}>
            {label}
          </text>
        ))}
      </g>
    </svg>
  );
}

/** Le jour touché : son poids et sa date, au-dessus de la courbe. */
function Reading({ point, x, y }: { point: WeighIn; x: number; y: number }) {
  const labelX = Math.min(W - 62, Math.max(62, x));
  return (
    <g>
      <line x1={x} x2={x} y1={20} y2={BOTTOM + 6} stroke="#ffffff40" />
      <circle cx={x} cy={y} r="5" fill="#fff" stroke="#05050a" strokeWidth="2" />
      <text
        x={labelX}
        y={14}
        textAnchor="middle"
        className="fill-white font-card text-[17px] font-extrabold"
      >
        {formatWeightKg(point.weightKg)} kg
        <tspan dx="6" className="font-sans text-[11px] font-medium" fill="#c3c3cf">
          {shortDate(point.date)}
        </tspan>
      </text>
    </g>
  );
}
