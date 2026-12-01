// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NutritionHistoryRow } from "@/lib/nutrition/habits";

const store: Array<{ name: string }> = [];
const create = vi.fn(async (_userId: string, data: { name: string }) => {
  await new Promise((r) => setTimeout(r, 1));
  store.push({ name: data.name });
  return data;
});

vi.mock("@/hooks/useCustomFoods", () => ({
  customFoodsRepo: { list: vi.fn(async () => [...store]), create },
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: null }) }));

const { autoSaveFrequentFoods } = await import("./useAutoSaveFrequentFoods");

function row(date: string, name: string): NutritionHistoryRow {
  return {
    date,
    meal: "dejeuner",
    name,
    created_at: `${date}T12:00:00Z`,
    calories: 248,
    proteins: 46.5,
    carbs: 0,
    fats: 5.4,
    base_calories: 165,
    base_proteins: 31,
    base_carbs: 0,
    base_fats: 3.6,
    serving_count: 1,
    consumed_quantity: 150,
    consumed_unit: "g",
    consumed_grams_per_unit: null,
  };
}

const HISTORY = [
  row("2026-11-01", "Poulet (blanc cuit)"),
  row("2026-11-02", "Poulet (blanc cuit)"),
  row("2026-11-01", "Patates douces"),
  row("2026-11-02", "Patates douces"),
];

beforeEach(() => {
  store.length = 0;
  create.mockClear();
  localStorage.clear();
});

describe("autoSaveFrequentFoods", () => {
  it("crée chaque aliment saisi deux fois, une seule fois", async () => {
    expect(await autoSaveFrequentFoods("u1", HISTORY)).toBe(2);
    expect(await autoSaveFrequentFoods("u1", HISTORY)).toBe(0);
    expect(store.map((s) => s.name).sort()).toEqual(["Patates douces", "Poulet (blanc cuit)"]);
  });

  it("ne recrée pas un aliment déjà présent sur le serveur (autre appareil)", async () => {
    expect(await autoSaveFrequentFoods("u1", HISTORY, [{ name: "Patates douces" }])).toBe(1);
    expect(store.map((s) => s.name)).toEqual(["Poulet (blanc cuit)"]);
  });

  it("un aliment supprimé de « Mes aliments » ne revient pas sur cet appareil", async () => {
    await autoSaveFrequentFoods("u1", HISTORY);
    store.length = 0; // le joueur supprime tout
    expect(await autoSaveFrequentFoods("u1", HISTORY)).toBe(0);
  });

  it("deux passes simultanées ne créent pas de doublon", async () => {
    const [a, b] = await Promise.all([
      autoSaveFrequentFoods("u1", HISTORY),
      autoSaveFrequentFoods("u1", HISTORY),
    ]);
    expect(a + b).toBe(2);
    expect(store).toHaveLength(2);
  });
});
