// Journée nutrition « complète » côté serveur — MÊME règle que
// src/lib/nutrition/dayCompletion.ts (INVARIANTS §6.1) : une journée entamée
// ne compte dans une moyenne que si elle est bouclée par le joueur ou si le
// dîner est saisi. Une journée incomplète est une ABSENCE de donnée, jamais une
// sous-consommation ; une journée vide n'est jamais « 0 ».
//
// Recopiée ici parce qu'une edge function ne peut pas importer `src/` ; le test
// `day-completion.test.ts` vérifie que les deux règles donnent le même résultat.

/** Le repas dont la présence suffit à considérer la journée complète. */
export const DAY_COMPLETING_MEAL = "diner";

export function completeDates(
  rows: ReadonlyArray<{ date: string; meal: string | null }>,
  closedDates: ReadonlySet<string>,
): Set<string> {
  const withEntries = new Set<string>();
  const withDinner = new Set<string>();
  for (const r of rows) {
    withEntries.add(r.date);
    if (r.meal === DAY_COMPLETING_MEAL) withDinner.add(r.date);
  }
  const out = new Set<string>();
  for (const date of withEntries) {
    if (closedDates.has(date) || withDinner.has(date)) out.add(date);
  }
  return out;
}
