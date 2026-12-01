import { describe, expect, it } from "vitest";
import { completeDates as serverCompleteDates, DAY_COMPLETING_MEAL } from "./day-completion.ts";
import {
  completeDates as clientCompleteDates,
  DAY_COMPLETING_MEAL as CLIENT_DAY_COMPLETING_MEAL,
} from "../../../src/lib/nutrition/dayCompletion.ts";
import { MEAL_SLUGS } from "./meals.ts";

/**
 * L'analyse des micronutriments (edge function) applique la règle des journées
 * complètes d'INVARIANTS §6.1. Elle ne peut pas importer `src/` : elle en garde
 * une copie, qui doit rester identique à la règle du client.
 */
describe("journée complète — règle serveur identique à la règle client", () => {
  it("même repas de clôture", () => {
    expect(DAY_COMPLETING_MEAL).toBe(CLIENT_DAY_COMPLETING_MEAL);
  });

  // Toutes les combinaisons : chaque repas seul, avec ou sans clôture, et une
  // clôture sans aucun aliment (jamais complète : jamais « 0 kcal »).
  const dates = MEAL_SLUGS.map((_, i) => `2026-11-${String(i + 10).padStart(2, "0")}`);
  const rows = MEAL_SLUGS.map((meal, i) => ({ date: dates[i], meal }));
  const cases: Array<[string, Set<string>]> = [
    ["sans clôture", new Set()],
    ["tout bouclé", new Set(dates)],
    ["clôture d'un jour vide", new Set(["2026-11-30"])],
    ["un jour bouclé", new Set([dates[0]])],
  ];

  for (const [label, closed] of cases) {
    it(label, () => {
      const server = [...serverCompleteDates(rows, closed)].sort();
      const client = [...clientCompleteDates(rows, closed)].sort();
      expect(server).toEqual(client);
    });
  }

  it("une journée sans dîner ni clôture n'est pas complète", () => {
    // Les repas viennent de MEAL_SLUGS (garde-fou meals.sync : aucune liste recopiée).
    const [morning, noon] = MEAL_SLUGS.filter((m) => m !== DAY_COMPLETING_MEAL);
    const result = serverCompleteDates(
      [
        { date: "2026-11-17", meal: morning },
        { date: "2026-11-17", meal: noon },
        { date: "2026-11-23", meal: DAY_COMPLETING_MEAL },
      ],
      new Set(),
    );
    expect([...result]).toEqual(["2026-11-23"]);
  });
});
