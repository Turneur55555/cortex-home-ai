// Les huit dernières semaines du journal, jour par jour : noté en entier, commencé, ou rien. Zéro React,
// zéro réseau, zéro couleur. « Noté en entier » suit la règle de `dayCompletion.ts`.

import { addDaysYMD, localWeekStartYMD } from "@/lib/dates";
import { completeDates, DAY_COMPLETING_MEALS } from "@/lib/nutrition/dayCompletion";

const WEEKS = 8;
/** En dessous, un écart entre la semaine et le week-end n'est que du hasard. */
const MIN_WEEKEND_DAYS = 6;
const WEEKEND_GAP = 0.15;
const SOLID_RATE = 0.85;

export type JournalDay = "complete" | "started" | "empty";

/** Ce qui fait le plus défaut au journal. */
export type JournalGap =
  | { kind: "none" }
  | { kind: "weekend"; complete: number; days: number }
  | { kind: "dinner"; days: number }
  | { kind: "days"; days: number };

interface MealJournal {
  /** Une colonne par semaine, du lundi au dimanche ; `null` hors de la période. */
  weeks: Array<{ monday: string; days: Array<JournalDay | null> }>;
  complete: number;
  days: number;
  gap: JournalGap;
}

/** Le lundi de la première colonne : la dernière est celle d'hier, le dernier jour fini. */
export function journalStart(today: string): string {
  const yesterday = new Date(`${addDaysYMD(today, -1)}T12:00:00`);
  return addDaysYMD(localWeekStartYMD(yesterday), -7 * (WEEKS - 1));
}

export function buildMealJournal({
  rows,
  closedDates,
  since,
  today,
}: {
  rows: ReadonlyArray<{ date: string; meal: string | null }>;
  closedDates: ReadonlySet<string>;
  /** Premier jour de l'objectif : rien d'antérieur n'est compté. */
  since: string | null;
  today: string;
}): MealJournal {
  const complete = completeDates(rows, closedDates);
  const mealsByDate = new Map<string, Set<string | null>>();
  for (const { date, meal } of rows) {
    mealsByDate.set(date, (mealsByDate.get(date) ?? new Set()).add(meal));
  }
  const stateOf = (date: string): JournalDay =>
    complete.has(date) ? "complete" : mealsByDate.has(date) ? "started" : "empty";

  const [lunch, dinner] = DAY_COMPLETING_MEALS;
  const first = journalStart(today);
  const from = since && since > first ? since : first;
  const week = { complete: 0, days: 0 };
  const weekend = { complete: 0, days: 0 };
  let withoutDinner = 0;

  const weeks = Array.from({ length: WEEKS }, (_, index) => {
    const monday = addDaysYMD(first, index * 7);
    const days = Array.from({ length: 7 }, (_, day) => {
      const date = addDaysYMD(monday, day);
      if (date < from || date >= today) return null;
      const state = stateOf(date);
      const part = day < 5 ? week : weekend;
      part.days += 1;
      if (state === "complete") part.complete += 1;
      const meals = mealsByDate.get(date);
      if (state === "started" && meals?.has(lunch) && !meals.has(dinner)) withoutDinner += 1;
      return state;
    });
    return { monday, days };
  });

  const days = week.days + weekend.days;
  const total = week.complete + weekend.complete;
  return {
    weeks,
    complete: total,
    days,
    gap: biggestGap({ week, weekend, withoutDinner, days, complete: total }),
  };
}

function biggestGap({
  week,
  weekend,
  withoutDinner,
  days,
  complete,
}: {
  week: { complete: number; days: number };
  weekend: { complete: number; days: number };
  withoutDinner: number;
  days: number;
  complete: number;
}): JournalGap {
  if (days === 0 || complete / days >= SOLID_RATE) return { kind: "none" };
  if (
    weekend.days >= MIN_WEEKEND_DAYS &&
    week.complete / week.days - weekend.complete / weekend.days >= WEEKEND_GAP
  ) {
    return { kind: "weekend", ...weekend };
  }
  const missing = days - complete;
  return withoutDinner * 2 >= missing
    ? { kind: "dinner", days: withoutDinner }
    : { kind: "days", days: missing };
}
