/**
 * LES TRENTE DERNIERS JOURS, UN PAR UN : NOTÉ EN ENTIER, À FINIR, OU VIDE. EN PUR.
 *
 * Logique PURE (zéro React, zéro réseau, zéro couleur). « Noté en entier » suit la règle de `dayCompletion.ts`. La journée
 * d'aujourd'hui n'est pas finie : tant que le déjeuner et le dîner ne sont pas notés, elle n'est ni complète ni à finir.
 */

import { addDaysYMD } from "@/lib/dates";
import { groupBy } from "@/lib/groupBy";
import {
  averageOverCompleteDays,
  completeDates,
  DAY_COMPLETING_MEALS,
  type CompleteDaysAverage,
  type DayTotals,
} from "./dayCompletion";
import { mealTotals } from "./mealFoods";
import type { MealSlug } from "./meals";

export const MONTH_DAYS = 30;

export type MonthDayState = "complete" | "started" | "empty" | "today";

export interface MonthDay extends DayTotals {
  state: MonthDayState;
}

export interface MealMonth {
  /** Des semaines du lundi au dimanche ; `null` hors de la période. */
  weeks: Array<Array<MonthDay | null>>;
  counts: Record<MonthDayState, number>;
  /** Les journées commencées, la plus récente d'abord. */
  toFinish: MonthDay[];
  /** Le repas qui manque, seul, à la plupart d'entre elles, et lesquelles. */
  missing: { meal: MealSlug; days: MonthDay[] } | null;
  /** Moyennes des seules journées complètes. */
  average: { week: CompleteDaysAverage; month: CompleteDaysAverage };
}

interface MonthRow {
  date: string;
  meal: string | null;
  name: string | null;
  calories: number | null;
  proteins: number | null;
  carbs: number | null;
  fats: number | null;
}

export const monthStart = (today: string) => addDaysYMD(today, 1 - MONTH_DAYS);

/** Le premier repas à noter pour finir une journée : le déjeuner, puis le dîner. */
export const missingMeal = (logged: ReadonlySet<string | null>): MealSlug | null =>
  DAY_COMPLETING_MEALS.find((meal) => !logged.has(meal)) ?? null;

/** Lundi = 0, dimanche = 6. */
const weekday = (date: string) => (new Date(`${date}T12:00:00`).getDay() + 6) % 7;

export function buildMealMonth({
  rows,
  closedDates,
  today,
}: {
  rows: readonly MonthRow[];
  closedDates: ReadonlySet<string>;
  today: string;
}): MealMonth {
  const complete = completeDates(rows, closedDates);
  const byDate = groupBy(rows, (row) => row.date);
  const days = Array.from({ length: MONTH_DAYS }, (_, index): MonthDay => {
    const date = addDaysYMD(monthStart(today), index);
    const logged = byDate.get(date);
    const state = complete.has(date)
      ? "complete"
      : date === today
        ? "today"
        : logged
          ? "started"
          : "empty";
    return { date, state, ...mealTotals(logged ?? []) };
  });

  const before = Array.from({ length: weekday(days[0].date) }, () => null);
  const cells = [...before, ...days];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => cells[week * 7 + day] ?? null),
  );

  const counts: Record<MonthDayState, number> = { complete: 0, started: 0, empty: 0, today: 0 };
  for (const { state } of days) counts[state] += 1;

  const toFinish = days.filter(({ state }) => state === "started").reverse();
  const [lunch, dinner] = DAY_COMPLETING_MEALS;
  const lacking = (meal: MealSlug, other: MealSlug) =>
    toFinish.filter(({ date }) => {
      const meals = new Set(byDate.get(date)?.map((row) => row.meal));
      return meals.has(other) && !meals.has(meal);
    });
  const missing = [
    { meal: dinner, days: lacking(dinner, lunch) },
    { meal: lunch, days: lacking(lunch, dinner) },
  ].find(({ days: awaiting }) => awaiting.length * 2 > toFinish.length);

  return {
    weeks,
    counts,
    toFinish,
    missing: missing ?? null,
    average: {
      week: averageOverCompleteDays(days, 7, complete),
      month: averageOverCompleteDays(days, MONTH_DAYS, complete),
    },
  };
}
