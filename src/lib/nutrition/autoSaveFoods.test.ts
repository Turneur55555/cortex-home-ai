import { describe, expect, it } from "vitest";
import type { NutritionHistoryRow } from "./habits";
import { foodsToAutoSave } from "./autoSaveFoods";

function row(
  date: string,
  name: string,
  grams: number,
  per100: [number, number, number, number],
  unit: string | null = "g",
): NutritionHistoryRow {
  const [k, p, c, f] = per100;
  return {
    date,
    meal: "dejeuner",
    name,
    created_at: `${date}T12:00:00Z`,
    calories: Math.round((k * grams) / 100),
    proteins: (p * grams) / 100,
    carbs: (c * grams) / 100,
    fats: (f * grams) / 100,
    base_calories: k,
    base_proteins: p,
    base_carbs: c,
    base_fats: f,
    serving_count: 1,
    consumed_quantity: grams,
    consumed_unit: unit,
    consumed_grams_per_unit: null,
  };
}

const POULET: [number, number, number, number] = [165, 31, 0, 3.6];
const HARISSA: [number, number, number, number] = [76.4, 2.7, 7.3, 2.9];

describe("foodsToAutoSave — « Mes aliments » se remplit tout seul", () => {
  it("enregistre un aliment saisi deux fois, avec ses valeurs /100 g et son poids habituel", () => {
    const rows = [
      row("2026-11-01", "Poulet (blanc cuit)", 150, POULET),
      row("2026-11-02", "Poulet (blanc cuit)", 130, POULET),
      row("2026-11-03", "Poulet (blanc cuit)", 150, POULET),
    ];
    expect(foodsToAutoSave(rows, [])).toEqual([
      {
        name: "Poulet (blanc cuit)",
        calories: 165,
        proteins: 31,
        carbs: 0,
        fats: 3.6,
        default_serving_grams: 150,
      },
    ]);
  });

  it("n'enregistre pas un aliment saisi une seule fois", () => {
    expect(
      foodsToAutoSave([row("2026-11-07", "Ramen végétarien", 800, [76, 2.6, 14.4, 0.6])], []),
    ).toEqual([]);
  });

  it("réunit les variantes de nom d'un même aliment en une seule entrée", () => {
    const rows = [
      row("2026-11-03", "Harissa (sauce au piment), préemballée", 50, HARISSA),
      row("2026-11-04", "Harissa (sauce au piment), préemballée", 50, HARISSA),
      row("2026-11-06", "Harissa", 50, [35, 1.5, 2.5, 0.8]),
    ];
    const saved = foodsToAutoSave(rows, []);
    expect(saved.map((s) => s.name)).toEqual(["Harissa (sauce au piment), préemballée"]);
    expect(saved[0].calories).toBe(76);
  });

  it("ne recrée jamais un aliment déjà dans « Mes aliments » (même nom ou même identité)", () => {
    const rows = [
      row("2026-11-01", "Blanc de poulet cru", 150, [107, 23.4, 0, 1.5]),
      row("2026-11-02", "Blanc de poulet cru", 150, [107, 23.4, 0, 1.5]),
      row("2026-11-03", "Harissa", 50, HARISSA),
      row("2026-11-04", "Harissa", 50, HARISSA),
    ];
    const existing = [{ name: "blanc de poulet CRU" }, { name: "Harissa (Cap Bon)" }];
    expect(foodsToAutoSave(rows, existing)).toEqual([]);
  });

  it("garde séparés le même aliment cru et cuit", () => {
    const rows = [
      row("2026-11-01", "Riz blanc, cru", 30, [350, 7, 77.7, 0.6]),
      row("2026-11-02", "Riz blanc, cru", 30, [350, 7, 77.7, 0.6]),
      row("2026-11-03", "Riz blanc cuit", 180, [130, 2.7, 28, 0.3]),
      row("2026-11-04", "Riz blanc cuit", 180, [130, 2.7, 28, 0.3]),
    ];
    expect(foodsToAutoSave(rows, [{ name: "Riz blanc, cru" }]).map((s) => s.name)).toEqual([
      "Riz blanc cuit",
    ]);
  });

  it("ignore une saisie en portion (pas de valeur /100 g) et un nom écarté par le joueur", () => {
    const rows = [
      row("2026-11-01", "Whey", 1, [400, 80, 8, 6], "scoop"),
      row("2026-11-02", "Whey", 1, [400, 80, 8, 6], "scoop"),
      row("2026-11-01", "Kiwi SunGold", 120, [63, 1, 13, 0.3]),
      row("2026-11-02", "Kiwi SunGold", 120, [63, 1, 13, 0.3]),
    ];
    expect(foodsToAutoSave(rows, [], new Set(["kiwi sungold"]))).toEqual([]);
  });
});
