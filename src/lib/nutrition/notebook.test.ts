import { describe, expect, it } from "vitest";
import {
  drawnFoods,
  ingredientAmount,
  ingredientName,
  notebookPages,
  recentFoods,
  recipeEntry,
  recipeSteps,
  recipeTime,
  recipeTitle,
  rescaleMacros,
  type NotebookIngredient,
  type NotebookRecipe,
} from "./notebook";

/** Recettes, quantités et dates inventées. */
const recipe = (name: string, over: Partial<NotebookRecipe> = {}): NotebookRecipe => ({
  id: name,
  name,
  tags: null,
  prep_minutes: 20,
  cook_minutes: 20,
  ...over,
});
const ingredient = (
  name: string,
  grams: number | null,
  quantity: number | null = grams,
  unit: string | null = "g",
): NotebookIngredient => ({ name, grams, quantity, unit });

describe("les pages du carnet", () => {
  it("les plats, puis le rapide, les desserts et les sauces ; par ordre alphabétique dans chacun", () => {
    const pages = notebookPages([
      recipe("Sauce blanche", { prep_minutes: 5, cook_minutes: null }),
      recipe("Œufs mimosa", { prep_minutes: 10, cook_minutes: 5 }),
      recipe("Tarte fine", { tags: ["Dessert"] }),
      recipe("Gratin"),
      recipe("Étuvée"),
      recipe("Vinaigrette au miel"),
    ]);
    expect(pages.map(({ recipe: { name }, section }) => `${section} ${name}`)).toEqual([
      "plats Étuvée",
      "plats Gratin",
      "rapide Œufs mimosa",
      "dessert Tarte fine",
      "sauces Sauce blanche",
      "sauces Vinaigrette au miel",
    ]);
  });

  it("sans temps de préparation connu, une recette n'est pas promise rapide", () => {
    const [{ section }] = notebookPages([
      recipe("Poêlée", { prep_minutes: null, cook_minutes: 8 }),
    ]);
    expect(section).toBe("plats");
  });

  it("un titre crié retrouve ses minuscules, un sigle garde ses majuscules", () => {
    expect(recipeTitle("PATATE GARNIE")).toBe("Patate garnie");
    expect(recipeTitle("Le BLT de midi")).toBe("Le BLT de midi");
    expect(recipeTitle("BLT")).toBe("BLT");
  });

  it("un seul des deux temps connu, on dit lequel", () => {
    expect(recipeTime({ prep_minutes: 10, cook_minutes: 25 })).toEqual({
      minutes: 35,
      what: "en tout",
    });
    expect(recipeTime({ prep_minutes: 10, cook_minutes: null })?.what).toBe("à préparer");
    expect(recipeTime({ prep_minutes: null, cook_minutes: 25 })?.what).toBe("de cuisson");
    expect(recipeTime({ prep_minutes: null, cook_minutes: null })).toBeNull();
  });
});

describe("ce qui se dessine et se lit", () => {
  it("le plus lourd au milieu, ni les épices ni l'huile, cinq au plus", () => {
    const drawn = drawnFoods([
      ingredient("Sel", 500),
      ingredient("Huile d'olive", 400),
      ingredient("Tomates", 80),
      ingredient("Blanc de poulet", 200),
      ingredient("Riz", 90),
      ingredient("Avocat", 60),
      ingredient("Oignon", 50),
      ingredient("Citron", 10),
    ]);
    expect(drawn).toEqual(["poulet", "riz", "tomate", "avocat", "oignon"]);
  });

  it("deux ingrédients de la même famille pèsent ensemble ; sans rien à dessiner, un plat", () => {
    expect(
      drawnFoods([ingredient("Riz", 100), ingredient("Œufs", 60), ingredient("Œuf dur", 60)]),
    ).toEqual(["oeuf", "riz"]);
    expect(drawnFoods([ingredient("Sel", 2)])).toEqual(["plat"]);
  });

  it("les quantités se lisent comme en cuisine", () => {
    const read = (...args: Parameters<typeof ingredient>) =>
      ingredientAmount(ingredient(...args)).replace(/\u00a0/g, " ");
    expect(read("Poulet", 250)).toBe("250 g");
    expect(read("Avocat", 45, 0.33, "pièce")).toBe("⅓ pièce, 45 g");
    expect(read("Œufs", 150, 2.5, "pièce")).toBe("2 ½ pièces, 150 g");
    expect(read("Skyr", 45, 3, "EL")).toBe("3 c. à soupe, 45 g");
    expect(read("Lait", 180, 180, "ml")).toBe("180 ml");
    expect(read("Poivre", 0, 0, "g")).toBe("à ton goût");
    expect(read("Sauce", null, 0, "pour servir")).toBe("pour servir");
  });

  it("un nom perd sa parenthèse, jamais tout entier", () => {
    expect(ingredientName("bœuf haché maigre (10% MG)")).toBe("Bœuf haché maigre");
    expect(ingredientName("(au choix)")).toBe("(au choix)");
  });

  it("une étape par ligne, ou une par phrase quand tout est d'un bloc", () => {
    expect(recipeSteps("1. Coupe.\n2) Cuis 5 min.\n\n- Sers.")).toEqual([
      "Coupe.",
      "Cuis 5 min.",
      "Sers.",
    ]);
    expect(recipeSteps("Coupe les légumes. Cuis à 180 °C. Sers.")).toHaveLength(3);
    expect(recipeSteps(null)).toEqual([]);
    expect(recipeSteps("  ")).toEqual([]);
  });
});

describe("les valeurs d'une part", () => {
  const macros = { calories: 400, proteins: 30 };
  const dish = (servings: number, ...grams: (number | null)[]) => ({
    servings,
    ingredients: grams.map((value) => ({ grams: value })),
  });

  it("suivent le poids des ingrédients et le nombre de parts", () => {
    expect(rescaleMacros(macros, dish(1, 200, 200), dish(1, 200, 400))).toEqual({
      calories: 600,
      proteins: 45,
    });
    expect(rescaleMacros(macros, dish(1, 200, 200), dish(2, 200, 200))).toEqual({
      calories: 200,
      proteins: 15,
    });
  });

  it("ne bougent pas quand aucun poids n'est connu", () => {
    expect(rescaleMacros(macros, dish(1, null), dish(1, 300))).toBe(macros);
    expect(rescaleMacros(macros, dish(1, 300), dish(1, null))).toBe(macros);
  });

  it("une demi-part se note avec ses valeurs, et celles d'une part entière", () => {
    const perServingMacros = { calories: 543, protein: 53.4, carbs: 49, fat: 15 };
    expect(recipeEntry({ id: "r1", name: "Gratin", perServingMacros }, 0.5)).toMatchObject({
      entry_source: "recipe",
      recipe_id: "r1",
      calories: 272,
      proteins: 26.7,
      base_calories: 543,
      base_proteins: 53.4,
      serving_count: 0.5,
    });
  });
});

it("mangé ces deux dernières semaines, pas avant", () => {
  const eaten = recentFoods(
    [
      { name: "Blanc de poulet grillé", date: "2026-03-18" },
      { name: "Riz basmati", date: "2026-03-06" },
      { name: null, date: "2026-03-19" },
    ],
    "2026-03-20",
  );
  expect(eaten.has("poulet")).toBe(true);
  expect(eaten.has("riz")).toBe(false);
});
