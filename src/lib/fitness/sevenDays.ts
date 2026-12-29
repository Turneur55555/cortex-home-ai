// « Tes 7 derniers jours » : une ligne par habitude, une case par jour. Zéro React, zéro réseau.

import { addDaysYMD } from "@/lib/dates";

const DAYS = 7;

/** Les sept derniers jours, aujourd'hui en dernier. */
export const lastSevenDays = (today: string): string[] =>
  Array.from({ length: DAYS }, (_, index) => addDaysYMD(today, index - DAYS + 1));

export interface HabitRow {
  id: "sessions" | "meals" | "proteins" | "weighIns";
  /** `null` : la source ne se lit pas (encore). Ce n'est pas « aucun jour ». */
  days: boolean[] | null;
}

type Dates = ReadonlySet<string> | null;

/** Les protéines ne se jugent que contre un objectif : sans lui, pas de ligne. */
export function buildHabitRows({
  today,
  sessionDates,
  completeDates,
  meals,
  proteinGoalG,
  weighInDates,
}: {
  today: string;
  sessionDates: Dates;
  /** Les journées notées en entier (`dayCompletion.ts`). */
  completeDates: Dates;
  meals: ReadonlyArray<{ date: string; proteins: number | null }> | null;
  proteinGoalG: number | null;
  weighInDates: Dates;
}): HabitRow[] {
  const dates = lastSevenDays(today);
  const row = (id: HabitRow["id"], known: Dates): HabitRow => ({
    id,
    days: known && dates.map((date) => known.has(date)),
  });
  return [
    row("sessions", sessionDates),
    row("meals", completeDates),
    ...(proteinGoalG ? [row("proteins", meals && datesAtGoal(meals, proteinGoalG))] : []),
    row("weighIns", weighInDates),
  ];
}

/** Les jours où les protéines notées atteignent l'objectif, au gramme affiché. */
function datesAtGoal(
  meals: ReadonlyArray<{ date: string; proteins: number | null }>,
  goalG: number,
): ReadonlySet<string> {
  const eaten = new Map<string, number>();
  for (const { date, proteins } of meals) eaten.set(date, (eaten.get(date) ?? 0) + (proteins ?? 0));
  return new Set([...eaten].flatMap(([date, grams]) => (Math.round(grams) >= goalG ? [date] : [])));
}
