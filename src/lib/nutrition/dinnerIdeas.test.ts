import { describe, expect, it } from "vitest";
import { dinnerEntries, dinnerIdeas } from "./dinnerIdeas";
import type { NutritionHistoryRow } from "./habits";

const food = (
  date: string,
  name: string,
  calories: number | null,
  proteins: number,
  meal = "diner",
): NutritionHistoryRow => ({
  date,
  meal,
  name,
  created_at: `${date}T19:00:00Z`,
  calories,
  proteins,
  carbs: 10,
  fats: 5,
  base_calories: 100,
  base_proteins: 10,
  base_carbs: 10,
  base_fats: 5,
  serving_count: 1,
  consumed_quantity: 150,
  consumed_unit: "g",
  consumed_grams_per_unit: null,
});

const HISTORY = [
  food("2026-12-22", "Blanc de poulet cru", 180, 40),
  food("2026-12-22", "Riz blanc, cru", 280, 6),
  food("2026-12-21", "Riz blanc, cru", 300, 6),
  food("2026-12-21", "Blanc de poulet cru", 180, 40),
  food("2026-12-14", "Saumon fumé", 340, 45),
  food("2026-12-14", "Fromage blanc 0%", 173, 22),
  food("2026-11-20", "Pizza (surgelée)", 1100, 50),
  food("2026-09-20", "Thon, boîte", 400, 90),
];
const ideas = (over: Partial<Parameters<typeof dinnerIdeas>[0]> = {}) =>
  dinnerIdeas({
    history: HISTORY,
    date: "2026-12-23",
    remainingCalories: 909,
    remainingProteins: 77,
    ...over,
  });

describe("dinnerIdeas — des dîners réels qui rentrent", () => {
  it("les dîners du moment d'abord, le plus protéiné en tête ; un ancien ne fait que compléter", () => {
    expect(ideas().map((idea) => [idea.date, idea.calories, idea.proteins])).toEqual([
      ["2026-12-14", 513, 67],
      ["2026-12-22", 460, 46],
      ["2026-09-20", 400, 90],
    ]);
  });

  it("jamais un dîner qui dépasse ce qu'il reste", () => {
    expect(ideas({ remainingCalories: 480 }).every((idea) => idea.calories <= 480)).toBe(true);
    expect(ideas({ remainingCalories: 200 })).toEqual([]);
  });

  it("le même dîner mangé plusieurs fois ne prend qu'une place : la plus récente", () => {
    expect(ideas().filter((idea) => /riz/i.test(idea.label))).toHaveLength(1);
  });

  it("des noms courts, le plus protéiné d'abord", () => {
    expect(ideas()[0].label).toBe("Saumon, fromage blanc");
    expect(ideas()[1].label).toBe("Poulet, riz");
  });

  it("ignore la journée affichée, les autres repas, un aliment sans calories, un dîner à moitié noté", () => {
    const history = [
      food("2026-12-23", "Aujourd'hui", 500, 50),
      food("2026-12-20", "Déjeuner", 500, 50, "dejeuner"),
      food("2026-12-19", "Sans calories", null, 50),
      food("2026-12-18", "Kebab", 220, 22),
    ];
    expect(ideas({ history })).toEqual([]);
  });

  it("sans objectif : propose quand même, sans filtre", () => {
    const all = ideas({ remainingCalories: null, remainingProteins: null });
    expect(all.some((idea) => idea.calories === 1100)).toBe(true);
  });

  it("reprend les valeurs notées, sans l'ancienne date ni l'ancien repas", () => {
    const [entry] = dinnerEntries(ideas()[0]);
    expect(entry).toMatchObject({ name: "Saumon fumé", calories: 340, percentage_consumed: 100 });
    expect(entry).not.toHaveProperty("date");
    expect(entry).not.toHaveProperty("created_at");
  });
});
