import { useState } from "react";
import { CARD_SURFACE, SOFT_TEXT } from "@/components/shared/noteStyles";
import type { NutritionGoals } from "@/hooks/useNutritionGoals";
import { dayMonth } from "@/lib/fitness/pilot";
import type { CompleteDaysAverage } from "@/lib/nutrition/dayCompletion";
import type { MealMonth, MonthDay, MonthDayState } from "@/lib/nutrition/mealMonth";
import { cn } from "@/lib/utils";

type Metric = keyof Pick<CompleteDaysAverage, "calories" | "proteins" | "carbs" | "fats">;
const METRICS: Record<Metric, { label: string; unit: string }> = {
  calories: { label: "Calories", unit: "kcal" },
  proteins: { label: "Protéines", unit: "g" },
  carbs: { label: "Glucides", unit: "g" },
  fats: { label: "Lipides", unit: "g" },
};
const ORDER = Object.keys(METRICS) as Metric[];

const STATES: Record<MonthDayState, string> = {
  complete: "complète",
  started: "à finir",
  empty: "vide",
  today: "en cours",
};
const LEGEND: ReadonlyArray<[state: MonthDayState, dot: string]> = [
  ["complete", "border-primary-bright bg-primary-bright/25"],
  ["started", "border-warning"],
  ["empty", "border-dashed border-white/40"],
];

const whole = (value: number) => Math.round(value).toLocaleString("fr-FR");
const days = (count: number) =>
  `${count} journée${count > 1 ? "s" : ""} complète${count > 1 ? "s" : ""}`;

/** « Jour par jour » : un rond par journée, plein quand l'objectif est atteint. Le toucher ouvre la journée. */
export function MonthCard({
  month,
  goals,
  onOpenDay,
}: {
  month: MealMonth;
  goals: NutritionGoals | null | undefined;
  onOpenDay: (date: string) => void;
}) {
  const [metric, setMetric] = useState<Metric>("calories");
  const { label, unit } = METRICS[metric];
  const goal = goals?.[metric] ?? null;
  const all = month.weeks.flat().filter((day) => day !== null);
  // Sans objectif, le rond plein est la plus grosse journée.
  const full = goal ?? Math.max(1, ...all.map((day) => day[metric]));
  const { week, month: whole30 } = month.average;
  return (
    <section aria-label="Jour par jour" className={cn(CARD_SURFACE, "px-3 pb-4 pt-4")}>
      <h2 className="px-1 font-card text-[25px] font-extrabold leading-none">Jour par jour</h2>
      <p className={cn(SOFT_TEXT, "mt-1 px-1")}>
        {goal === null
          ? "Un rond plein : ta plus grosse journée."
          : `Un rond plein : ton objectif, ${whole(goal)} ${unit}.`}
      </p>
      <div className="mt-3 flex gap-1 rounded-2xl bg-white/[0.07] p-1">
        {ORDER.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === metric}
            onClick={() => setMetric(key)}
            className={cn(
              "h-10 min-w-0 flex-1 rounded-xl text-[13.5px] font-semibold",
              key === metric ? "bg-foreground text-background" : "text-[#c3c3cf]",
            )}
          >
            {METRICS[key].label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-7 gap-y-1.5 text-center">
        {["L", "M", "M", "J", "V", "S", "D"].map((name, i) => (
          <span key={i} aria-hidden className="pb-0.5 text-[12.5px] font-bold text-[#a9a9b8]">
            {name}
          </span>
        ))}
        {month.weeks
          .flat()
          .map((day, i) =>
            day ? (
              <DayRing
                key={day.date}
                day={day}
                share={Math.min(1, day[metric] / full)}
                value={`${whole(day[metric])} ${unit}`}
                onOpen={() => onOpenDay(day.date)}
              />
            ) : (
              <span key={i} />
            ),
          )}
      </div>

      <ul className="mt-3 flex justify-center gap-4 text-[13px] text-[#c3c3cf]">
        {LEGEND.map(([state, dot]) => (
          <li key={state} className="flex items-center gap-1.5">
            <span aria-hidden className={cn("h-3.5 w-3.5 rounded-full border-2", dot)} />
            <span>
              <b className="text-foreground">{month.counts[state]}</b> {STATES[state]}
              {state !== "started" && month.counts[state] > 1 && "s"}
            </span>
          </li>
        ))}
      </ul>

      {whole30.completeDays > 0 && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-[20px] bg-white/[0.06] px-4 py-3">
          <p className={SOFT_TEXT}>
            En moyenne par jour, sur {days(whole30.completeDays)}
            {week.completeDays > 0 && (
              <>
                <br />
                {`Ces 7 derniers jours : ${whole(week[metric])}\u00a0${unit}`}
              </>
            )}
          </p>
          <p className="shrink-0 font-card text-[34px] font-extrabold leading-none">
            {whole(whole30[metric])} <span className="text-[17px]">{unit}</span>
            <span className="sr-only"> de {label.toLowerCase()}</span>
          </p>
        </div>
      )}
    </section>
  );
}

const RADIUS = 21;
const AROUND = 2 * Math.PI * RADIUS;

function DayRing({
  day,
  share,
  value,
  onOpen,
}: {
  day: MonthDay;
  /** Part du rond remplie, de 0 à 1. */
  share: number;
  value: string;
  onOpen: () => void;
}) {
  const { date, state } = day;
  const isEmpty = state === "empty";
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${dayMonth(date)} : ${isEmpty ? "" : `${value}, `}${STATES[state]}`}
      className="relative mx-auto aspect-square w-[46px] max-w-full active:scale-95"
    >
      <svg aria-hidden viewBox="0 0 50 50" className="absolute inset-0 -rotate-90 fill-none">
        <circle
          cx="25"
          cy="25"
          r={RADIUS}
          strokeWidth={isEmpty ? 1.8 : 5}
          strokeDasharray={isEmpty ? "4 4.25" : undefined}
          className={cn(
            isEmpty ? "stroke-white/25" : "stroke-white/10",
            state === "complete" && "fill-primary-bright/15",
          )}
        />
        {share > 0 && (
          <circle
            cx="25"
            cy="25"
            r={RADIUS}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={`${share * AROUND} ${AROUND}`}
            className={cn(
              "transition-[stroke-dasharray] duration-500",
              state === "started" ? "stroke-warning" : "stroke-primary-bright",
            )}
          />
        )}
      </svg>
      <span
        className={cn(
          "absolute inset-0 flex items-center justify-center font-card text-[20px] font-extrabold",
          isEmpty && "text-white/45",
        )}
      >
        {Number(date.slice(8))}
      </span>
      {state === "today" && (
        <span
          aria-hidden
          className="absolute -bottom-1.5 left-1/2 h-[5px] w-[5px] -translate-x-1/2 rounded-full bg-primary-glow"
        />
      )}
    </button>
  );
}
