import { describe, expect, it } from "vitest";
import { buildPlate, ofFood, plateAmount, type PlateRow } from "./plate";

const row = (name: string, calories: number, grams: number | null): PlateRow => ({
  name,
  calories,
  consumed_quantity: grams,
  consumed_unit: grams === null ? null : "g",
  consumed_grams_per_unit: null,
});
const times = (count: number, ...args: Parameters<typeof row>) =>
  Array.from({ length: count }, () => row(...args));

const MONTH = [
  ...times(20, "Blanc de poulet cru", 160, 150),
  ...times(20, "Riz blanc, cru", 175, 50),
  ...times(12, "Oeuf", 200, 130),
  ...times(9, "Carotte rondelles picard", 50, 180),
  ...times(14, "Peanut butter Crunchy", 190, 30),
  ...times(10, "Harissa (sauce au piment), préemballée", 38, 50),
  ...times(9, "Patate douce cuite", 120, 180),
  ...times(2, "Cookie au chocolat, préemballé", 390, 80),
  ...times(18, "Café au lait", 45, 190),
  ...times(19, "Beverages, MONSTER energy drink, low carb", 15, 100),
  ...times(6, "Beverages, MONSTER energy drink, low carb", 15, null),
];

describe("buildPlate", () => {
  it("le panier : les six aliments les plus lourds, et la boisson la plus fréquente", () => {
    const { solids, drink } = buildPlate(MONTH);
    expect(solids.map(({ label }) => label)).toEqual([
      "poulet",
      "patate douce", // même poids que les carottes, plus calorique
      "carottes",
      "œufs",
      "riz",
      "harissa",
    ]);
    expect(drink?.label).toBe("Monster");
  });

  it("d'où viennent les calories, tous aliments confondus", () => {
    const { sources } = buildPlate(MONTH);
    expect(sources.map(({ label, calories }) => [label, calories])).toEqual([
      ["riz", 3500],
      ["poulet", 3200],
      ["peanut butter", 2660],
      ["œufs", 2400],
      ["patate douce", 1080],
      ["café au lait", 810],
    ]);
  });

  it("le plus dense, face au plus proche qu'il dépasse avec bien moins de poids", () => {
    const { dense } = buildPlate(MONTH);
    expect([dense?.food.label, dense?.than.label]).toEqual(["peanut butter", "œufs"]);
  });

  it("rien à comparer : aucune phrase", () => {
    expect(buildPlate([row("Riz blanc, cru", 175, 50)]).dense).toBeNull();
    expect(buildPlate(times(3, "Peanut butter", 190, 30)).dense).toBeNull();
    expect(buildPlate([])).toEqual({ solids: [], drink: null, sources: [], dense: null });
  });

  it("une prise sans poids : l'aliment se compte en fois, son total serait faux", () => {
    const [food] = buildPlate([row("Pizza", 800, 300), row("Pizza", 900, null)]).solids;
    expect(plateAmount(food)).toEqual({ amount: "2 fois", name: "pizza" });
  });
});

describe("les mots du panier", () => {
  const amountOf = (rows: PlateRow[]) => {
    const { solids, drink } = buildPlate(rows);
    const { amount, name } = plateAmount(solids[0] ?? drink!);
    return `${amount} ${name}`;
  };

  it.each([
    [times(26, "Blanc de poulet cru", 160, 150), "3,9 kg de poulet"],
    [times(2, "Oeuf", 100, 500), "1 kg d'œufs"],
    [times(2, "Peanut butter", 190, 30), "60 g de peanut butter"],
    [times(16, "Café au lait", 45, 190), "3 L de café au lait"],
    [times(1, "Lait écrémé, UHT", 90, 250), "250 ml de lait"],
    [times(3, "Monster", 15, 100), "3 fois Monster"],
  ])("%#", (rows, text) => {
    expect(amountOf(rows)).toBe(text);
  });

  it("de ou d'", () => {
    expect(["œufs", "huile d'olive", "avocat", "harissa", "yaourt"].map(ofFood)).toEqual([
      "d'œufs",
      "d'huile d'olive",
      "d'avocat",
      "de harissa",
      "de yaourt",
    ]);
  });
});
