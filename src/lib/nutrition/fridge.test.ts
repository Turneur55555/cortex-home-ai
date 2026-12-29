import { describe, expect, it } from "vitest";
import { addDaysYMD } from "@/lib/dates";
import {
  buildFridge,
  foodMacros,
  fridgeEntry,
  trayVerdict,
  type FridgeBox,
  type SavedDish,
} from "./fridge";
import type { NutritionHistoryRow } from "./habits";

/** Valeurs inventées : le dépôt est public. */
const TODAY = "2026-12-23";
const PER_100: Record<string, [number, number]> = {
  "Blanc de poulet cru": [100, 24],
  "Riz blanc, cru": [350, 8],
  "Harissa (sauce)": [80, 2],
  Carottes: [30, 1],
  "Patate douce": [90, 2],
  Oeuf: [150, 12],
  "Œuf entier": [140, 12],
  Kiwi: [60, 1],
  SRIRACHA: [70, 1],
  Skyr: [60, 10],
};
const row = (ago: number, meal: string, name: string, grams: number): NutritionHistoryRow => {
  const [kcal, p] = PER_100[name];
  return {
    date: addDaysYMD(TODAY, -ago),
    meal,
    name,
    created_at: `${addDaysYMD(TODAY, -ago)}T12:00:00Z`,
    calories: Math.round((kcal * grams) / 100),
    proteins: (p * grams) / 100,
    carbs: 1,
    fats: 1,
    base_calories: kcal,
    base_proteins: p,
    base_carbs: 1,
    base_fats: 1,
    serving_count: 1,
    consumed_quantity: grams,
    consumed_unit: "g",
    consumed_grams_per_unit: null,
  };
};
const plate = (ago: number, meal: string, ...extra: Array<[string, number]>) => [
  row(ago, meal, "Blanc de poulet cru", 200),
  row(ago, meal, "Riz blanc, cru", 60),
  row(ago, meal, "Harissa (sauce)", 40),
  ...extra.map(([name, grams]) => row(ago, meal, name, grams)),
];
const HISTORY = [
  ...plate(1, "dejeuner", ["Carottes", 100]),
  ...plate(2, "dejeuner", ["Carottes", 100]),
  ...plate(3, "dejeuner", ["Carottes", 100]),
  ...plate(4, "diner", ["Patate douce", 200]),
  ...plate(5, "dejeuner", ["Patate douce", 200]),
  ...plate(1, "diner", ["Carottes", 100], ["Oeuf", 100]),
  ...plate(2, "diner", ["Carottes", 100], ["Oeuf", 100]),
  row(6, "diner", "Œuf entier", 60),
  row(70, "gouter", "Kiwi", 100),
];
const build = (over: Partial<Parameters<typeof buildFridge>[0]> = {}) =>
  buildFridge({
    history: HISTORY,
    savedMeals: [],
    customFoods: [],
    today: TODAY,
    meal: "diner",
    missing: null,
    ...over,
  });
const names = (boxes: readonly FridgeBox[]) => boxes.map((box) => box.name);

describe("buildFridge — les boîtes", () => {
  it("la base commune se dit une fois, chaque boîte porte ce qui la distingue", () => {
    const fridge = build();
    expect([...fridge.base].sort()).toEqual(["harissa", "poulet", "riz"]);
    expect(names(fridge.boxes)).toEqual(["Carottes", "Carottes, œufs", "Patate douce"]);
    expect(fridge.boxes[0]).toMatchObject({ calories: 472, savedId: null });
  });

  it("la boîte conseillée comble les protéines sans dépasser les calories, et passe devant", () => {
    const wide = build({ missing: { proteins: 70, calories: 900 } });
    expect(wide.boxes[0].name).toBe("Carottes, œufs");
    expect(wide.bestBoxId).toBe(wide.boxes[0].id);
    const tight = build({ missing: { proteins: 70, calories: 500 } });
    expect(tight.boxes[0].name).toBe("Carottes");
    expect(build({ missing: { proteins: 70, calories: 200 } }).bestBoxId).toBeNull();
    expect(build({ missing: { proteins: 0, calories: 900 } }).bestBoxId).toBeNull();
  });

  it("un plat mangé une seule fois n'est pas une boîte ; un autre repas a les siennes", () => {
    const history = [...HISTORY, ...plate(8, "diner", ["Skyr", 100])];
    expect(names(build({ history }).boxes)).not.toContain("Skyr");
    expect(build({ meal: "gouter" }).boxes).toEqual([]);
  });

  it("un repas enregistré reprend sa boîte ; les autres vont à part, sous leur nom", () => {
    const item = (name: string, grams: number) => row(0, "", name, grams);
    const savedMeals: SavedDish[] = [
      {
        id: "a",
        name: "Mon plat",
        saved_meal_items: [
          item("Blanc de poulet cru", 200),
          item("Riz blanc, cru", 60),
          item("Harissa (sauce)", 40),
          item("Carottes", 100),
        ],
      },
      { id: "b", name: "Glace maison", saved_meal_items: [item("Skyr", 200)] },
      { id: "c", name: "Hors connexion" },
    ];
    const fridge = build({ savedMeals });
    expect(fridge.boxes[0]).toMatchObject({ name: "Carottes", savedId: "a" });
    expect(names(fridge.otherBoxes)).toEqual(["Glace maison"]);
  });
});

describe("buildFridge — les étagères", () => {
  const shelf = (id: string, over = {}) =>
    build(over).shelves.find((s) => s.id === id)?.foods ?? [];

  it("deux libellés du même aliment n'en font qu'un, sous le plus noté", () => {
    expect(shelf("proteines").map((f) => [f.label, f.name, f.grams])).toEqual([
      ["poulet", "Blanc de poulet cru", 200],
      ["œufs", "Oeuf", 100],
    ]);
  });

  it("un aliment oublié deux mois quitte son étagère", () => {
    expect(shelf("fruits")).toEqual([]);
  });

  it("les valeurs corrigées dans « Mes aliments » priment", () => {
    const [chicken] = shelf("proteines", {
      customFoods: [
        { id: "x", name: "blanc de poulet cru", calories: 110, proteins: 25, carbs: 0, fats: 1 },
      ],
    });
    expect(foodMacros(chicken)).toMatchObject({ calories: 220, proteins: 50 });
  });

  it("une ligne dont le poids ne redonne pas les calories reste une portion", () => {
    const history = [{ ...row(1, "gouter", "Skyr", 100), calories: 200 }];
    const boxes = build({
      savedMeals: [{ id: "s", name: "S", saved_meal_items: history }],
    }).otherBoxes;
    expect(boxes[0].foods[0]).toMatchObject({ grams: null });
    expect(boxes[0].calories).toBe(200);
  });
});

describe("noter", () => {
  it("écrit le poids et les valeurs pour 100 g ; une portion n'invente ni l'un ni l'autre", () => {
    const [chicken] = build().shelves[0].foods;
    expect(fridgeEntry(chicken)).toMatchObject({
      calories: 200,
      base_calories: 100,
      consumed_quantity: 200,
      consumed_unit: "g",
      entry_source: "library",
    });
    expect(fridgeEntry({ ...chicken, grams: null })).toMatchObject({
      calories: 100,
      base_calories: null,
      consumed_quantity: null,
      consumed_unit: null,
    });
  });

  it("dit si l'objectif est atteint, manqué ou dépassé", () => {
    const left = { calories: 700, proteins: 60 };
    expect(trayVerdict({ calories: 500, proteins: 61 }, left).kind).toBe("reached");
    expect(trayVerdict({ calories: 500, proteins: 40 }, left)).toEqual({
      kind: "missing",
      amount: 20,
    });
    expect(trayVerdict({ calories: 800, proteins: 90 }, left)).toEqual({
      kind: "over",
      amount: 100,
    });
    expect(trayVerdict({ calories: 5, proteins: 5 }, { calories: null, proteins: null }).kind).toBe(
      "none",
    );
  });
});
