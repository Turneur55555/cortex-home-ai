import type { ReactNode } from "react";
import { GoldBody } from "@/components/corps/GoldBody";
import { shortDate } from "@/components/corps/chartAxis";
import { APP_THEME, textGlow } from "@/components/rpg/appTheme";
import { directionForField } from "@/lib/fitness/body";
import { isStale, type TapeBoard, type TapeField } from "@/lib/fitness/bodyBoard";
import type { MeasureField } from "@/lib/fitness/bodyMeasures";
import { daysBetweenYMD, relativeDaysLabel } from "@/lib/fitness/todayCard";
import { formatSignedKg, formatWeightKg, type WeighIn } from "@/lib/fitness/weightLog";
import { cn } from "@/lib/utils";

/** La scène : la largeur d'un iPhone, le corps au centre, les pieds sur le plateau de la balance. */
const W = 402;
const H = 512;
const BODY = { x: 102, y: 22, scale: 1.98 };
const x = (value: number) => `${(value / W) * 100}%`;
const y = (value: number) => `${(value / H) * 100}%`;

type Side = "left" | "right";
/** Une mesure : sur quel bord elle s'écrit, à quelle hauteur, et le point du corps qu'elle désigne. */
const CALLOUTS: ReadonlyArray<{
  field: TapeField;
  name: string;
  side: Side;
  top: number;
  point: readonly [number, number];
}> = [
  { field: "chest", name: "poitrine", side: "left", top: 66, point: [36, 50] },
  { field: "waist", name: "taille", side: "left", top: 156, point: [34, 82] },
  { field: "right_thigh", name: "cuisse droite", side: "left", top: 254, point: [30, 126] },
  { field: "left_arm", name: "bras", side: "right", top: 66, point: [79, 58] },
  { field: "hips", name: "hanches", side: "right", top: 156, point: [61, 106] },
  { field: "left_thigh", name: "cuisse gauche", side: "right", top: 254, point: [71, 126] },
];

/** Une variation d'un demi-centimètre tient dans l'erreur du mètre : elle ne se félicite pas. */
const NOTABLE_CM = 0.5;
/** Un tour repris à quelques jours de la séance ne mérite pas sa propre date. */
const SAME_SESSION_DAYS = 7;

/**
 * « Sur la balance » (choix de Nathan sur maquette, 29/12/2026) : le corps au centre, chaque mesure à sa
 * place, le poids sous les pieds. Une mesure se touche pour voir son historique et la noter, le corps
 * pour voir les derniers scans.
 */
export function Statue({
  tape,
  lastWeighIn,
  today,
  onMeasure,
  onScans,
}: {
  tape: TapeBoard;
  lastWeighIn: WeighIn | null;
  today: string;
  onMeasure: (field: MeasureField) => void;
  onScans: () => void;
}) {
  const body = { left: x(BODY.x), top: y(BODY.y), width: x(100 * BODY.scale) };
  return (
    <div className="relative -mx-5 mt-1.5 aspect-[402/512]">
      <Stage />
      <div className="absolute" style={body}>
        <GoldBody id="statue-gold" />
      </div>
      <Pointers />
      {/* Sous les mesures, qui se touchent d'abord. */}
      <button
        type="button"
        aria-label="Mes scans"
        onClick={onScans}
        className="absolute"
        style={{ ...body, height: y(200 * BODY.scale) }}
      />
      {CALLOUTS.map(({ field, name, side, top }) => (
        <Callout
          key={field}
          field={field}
          name={field === "left_arm" ? armName(tape) : name}
          tape={tape}
          side={side}
          top={y(top)}
          today={today}
          onOpen={() => onMeasure(field)}
        />
      ))}
      <Display lastWeighIn={lastWeighIn} today={today} onOpen={() => onMeasure("weight")} />
    </div>
  );
}

/** Un seul bras se dessine : son côté ne se précise que si l'autre diffère. */
function armName({ measures: { left_arm: left, right_arm: right } }: TapeBoard): string {
  return right && left?.value !== right.value ? "bras gauche" : "bras";
}

/** Le halo, et la balance : son plateau, sa façade, l'ombre des pieds. */
function Stage() {
  return (
    <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full">
      <defs>
        <radialGradient id="statue-aura">
          <stop offset="0" stopColor="#facc15" stopOpacity="0.26" />
          <stop offset="1" stopColor="#facc15" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="statue-shadow">
          <stop offset="0" stopColor="#000" stopOpacity="0.75" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="statue-plate" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3530" />
          <stop offset="1" stopColor="#1c1a20" />
        </linearGradient>
        <linearGradient id="statue-front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a1920" />
          <stop offset="1" stopColor="#0b0a10" />
        </linearGradient>
      </defs>
      <ellipse cx="201" cy="196" rx="165" ry="196" fill="url(#statue-aura)" />
      <path
        d="M112 404H290L322 442H80Z"
        fill="url(#statue-plate)"
        stroke="#ffffff2e"
        strokeLinejoin="round"
      />
      <path
        d="M80 442H322V490Q322 502 310 502H92Q80 502 80 490Z"
        fill="url(#statue-front)"
        stroke="#ffffff24"
      />
      <ellipse cx="150" cy="425" rx="26" ry="8" fill="url(#statue-shadow)" />
      <ellipse cx="252" cy="425" rx="26" ry="8" fill="url(#statue-shadow)" />
    </svg>
  );
}

/** Les traits qui mènent de chaque mesure à son point du corps. */
function Pointers() {
  return (
    <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full">
      {CALLOUTS.map(({ field, side, top, point }) => {
        const px = BODY.x + point[0] * BODY.scale;
        const py = BODY.y + point[1] * BODY.scale;
        const inward = side === "left" ? 1 : -1;
        return (
          <g key={field}>
            <line
              x1={side === "left" ? 106 : 296}
              y1={top + 17}
              x2={px - 7 * inward}
              y2={py}
              stroke="#ffffff45"
            />
            <circle
              cx={px}
              cy={py}
              r="4"
              fill="#05050a"
              strokeWidth="2"
              className="stroke-primary-glow"
            />
          </g>
        );
      })}
    </svg>
  );
}

function Callout({
  field,
  name,
  tape,
  side,
  top,
  today,
  onOpen,
}: {
  field: TapeField;
  name: string;
  tape: TapeBoard;
  side: Side;
  top: string;
  today: string;
  onOpen: () => void;
}) {
  const measure = tape.measures[field];
  const delta = measure?.delta || null;
  // Un tour repris depuis la séance dit sa date ; les autres ont celle du haut de la page.
  const isApart =
    measure !== null &&
    (tape.date === null || Math.abs(daysBetweenYMD(tape.date, measure.date)) > SAME_SESSION_DAYS);
  const isGood =
    delta !== null && Math.abs(delta) >= NOTABLE_CM && directionForField(field, delta) === "good";
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "absolute z-10 min-w-[72px] active:opacity-70",
        side === "left" ? "left-5 text-left" : "right-5 text-right",
      )}
      style={{ top }}
    >
      <span className="block font-card text-[31px] font-extrabold leading-[30px]">
        {measure ? formatWeightKg(measure.value) : "?"}
        {measure && <span className="sr-only"> cm</span>}
      </span>
      <span className="block whitespace-nowrap text-[12.5px] leading-[17px] text-[#a3a3b3]">
        {name}
      </span>
      {delta !== null && (
        <span
          className={cn(
            "block text-[12.5px] leading-4",
            isGood ? "font-bold text-emerald-400" : "text-[#a3a3b3]",
          )}
        >
          {formatSignedKg(delta)}
        </span>
      )}
      {isApart && <DateNote date={measure.date} today={today} />}
    </button>
  );
}

function DateNote({ date, today }: { date: string; today: string }) {
  return (
    <span
      className={cn(
        "block text-[12px] leading-4",
        isStale(date, today) ? "text-warning" : "text-[#a3a3b3]",
      )}
    >
      {shortDate(date)}
    </span>
  );
}

/** L'afficheur de la balance. Une pesée qui n'est ni d'aujourd'hui ni d'hier dit son âge. */
function Display({
  lastWeighIn,
  today,
  onOpen,
}: {
  lastWeighIn: WeighIn | null;
  today: string;
  onOpen: () => void;
}) {
  const age = lastWeighIn ? daysBetweenYMD(lastWeighIn.date, today) : 0;
  let content: ReactNode = <span className="text-[30px]">Me peser</span>;
  if (lastWeighIn) {
    content = (
      <>
        <span className="text-[50px]">{formatWeightKg(lastWeighIn.weightKg)}</span>
        <span className="ml-1.5 text-[20px] font-bold">kg</span>
        {age > 1 && (
          <span className="absolute inset-x-0 bottom-1 text-center font-sans text-[11px] font-semibold text-warning [text-shadow:none]">
            {relativeDaysLabel(lastWeighIn.date, today)}
          </span>
        )}
      </>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={
        lastWeighIn
          ? `Poids : ${formatWeightKg(lastWeighIn.weightKg)} kg, ${relativeDaysLabel(lastWeighIn.date, today)}`
          : undefined
      }
      className={cn(
        "absolute z-10 flex items-baseline justify-center font-card font-extrabold leading-none text-primary-glow active:opacity-80",
        age > 1 ? "pt-0" : "pt-[3px]",
      )}
      style={{
        left: x(80),
        top: y(442),
        width: x(242),
        height: y(60),
        textShadow: textGlow(APP_THEME.glow, 14),
      }}
    >
      {content}
    </button>
  );
}
