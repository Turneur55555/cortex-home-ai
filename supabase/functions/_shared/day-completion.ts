// Journée nutrition « complète » côté serveur — MÊME règle que
// src/lib/nutrition/dayCompletion.ts (INVARIANTS §6.1) : une journée entamée
// ne compte dans une moyenne que si elle est bouclée par le joueur ou si le
// déjeuner ET le dîner sont saisis. Une journée incomplète est une ABSENCE de donnée, jamais une
// sous-consommation ; une journée vide n'est jamais « 0 ».
//
// Recopiée ici parce qu'une edge function ne peut pas importer `src/` ; le test
// `day-completion.test.ts` vérifie que les deux règles donnent le même résultat.

/** Les repas dont la présence, ensemble, suffit à considérer la journée complète. */
export const DAY_COMPLETING_MEALS = ["dejeuner", "diner"];

export function completeDates(
  rows: ReadonlyArray<{ date: string; meal: string | null }>,
  closedDates: ReadonlySet<string>,
): Set<string> {
  const mealsByDate = new Map<string, Set<string | null>>();
  for (const { date, meal } of rows) {
    const meals = mealsByDate.get(date);
    if (meals) meals.add(meal);
    else mealsByDate.set(date, new Set([meal]));
  }
  const out = new Set<string>();
  for (const [date, meals] of mealsByDate) {
    if (closedDates.has(date) || DAY_COMPLETING_MEALS.every((m) => meals.has(m))) out.add(date);
  }
  return out;
}
