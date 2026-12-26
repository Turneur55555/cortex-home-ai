import { describe, expect, it } from "vitest";
import { completeDates as serverCompleteDates, DAY_COMPLETING_MEALS } from "./day-completion.ts";
import {
  completeDates as clientCompleteDates,
  DAY_COMPLETING_MEALS as CLIENT_DAY_COMPLETING_MEALS,
} from "../../../src/lib/nutrition/dayCompletion.ts";
import { MEAL_SLUGS } from "./meals.ts";

/**
 * L'analyse des micronutriments (edge function) applique la règle des journées
 * complètes d'INVARIANTS §6.1. Elle ne peut pas importer `src/` : elle en garde
 * une copie, qui doit rester identique à la règle du client.
 */
describe("journée complète — règle serveur identique à la règle client", () => {
  it("mêmes repas de clôture", () => {
    expect(DAY_COMPLETING_MEALS).toEqual(CLIENT_DAY_COMPLETING_MEALS);
  });

  // Toutes les combinaisons : chaque repas seul, avec ou sans clôture, et une
  // clôture sans aucun aliment (jamais complète : jamais « 0 kcal »).
  const dates = MEAL_SLUGS.map((_, i) => `2026-11-${String(i + 10).padStart(2, "0")}`);
  const rows = [
    ...MEAL_SLUGS.map((meal, i) => ({ date: dates[i], meal })),
    ...MEAL_SLUGS.map((meal) => ({ date: "2026-11-25", meal })),
  ];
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

  it("une journée sans déjeuner ou sans dîner, non bouclée, n'est pas complète", () => {
    // Les repas viennent de MEAL_SLUGS (garde-fou meals.sync : aucune liste recopiée).
    const [lunch, dinner] = DAY_COMPLETING_MEALS;
    const [morning] = MEAL_SLUGS;
    const result = serverCompleteDates(
      [
        { date: "2026-11-17", meal: morning },
        { date: "2026-11-17", meal: lunch },
        { date: "2026-11-18", meal: dinner },
        { date: "2026-11-23", meal: lunch },
        { date: "2026-11-23", meal: dinner },
      ],
      new Set(),
    );
    expect([...result]).toEqual(["2026-11-23"]);
  });
});
