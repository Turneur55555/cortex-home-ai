import { describe, expect, it } from "vitest";
import {
  fitsRemaining,
  foodList,
  isProteinRich,
  mealFoods,
  mealSummary,
  mealTotals,
  nextMealToLog,
} from "./mealFoods";
import { MEAL_SLUGS, type MealSlug } from "./meals";

const row = (name: string | null, calories: number | null, proteins: number | null) => ({
  name,
  calories,
  proteins,
  carbs: 1,
  fats: null,
});

const LUNCH = [
  row("Riz blanc, cru", 175, 3.5),
  row("Carotte rondelles picard", 41, 0.8),
  row("Blanc de poulet cru", 161, 35.1),
  row("Harissa (sauce au piment), préemballée", 38, 1.4),
];

describe("mealFoods — l'aliment phare d'abord", () => {
  it("le plus protéiné mène le repas, quel que soit l'ordre de saisie", () => {
    expect(mealFoods(LUNCH).map((food) => food.label)).toEqual([
      "poulet",
      "riz",
      "harissa",
      "carottes",
    ]);
    expect(mealFoods(LUNCH)[0].family).toBe("poulet");
  });

  it("le même aliment noté deux fois compte pour un, protéines additionnées", () => {
    const snack = mealFoods([
      row("Peanut butter Crunchy", 188, 15),
      row("Koro - Crispies aux protéines de pois", 76, 14.4),
      row("Koro - Crispies aux protéines de pois", 76, 14.4),
    ]);
    expect(snack.map(({ label, proteins }) => [label, proteins])).toEqual([
      ["crispies", 28.8],
      ["peanut butter", 15],
    ]);
  });

  it("à protéines égales, le plus calorique ; une valeur absente vaut zéro", () => {
    const foods = mealFoods([row("Monster", 15, 0), row("Origan", null, null), row("Pain", 90, 0)]);
    expect(foods.map((food) => food.label)).toEqual(["pain", "Monster", "origan"]);
  });

  it("aucun aliment : une liste vide, pas une erreur", () => {
    expect(mealFoods([])).toEqual([]);
  });
});

describe("mealSummary", () => {
  it("un ou deux aliments se nomment, au-delà on compte", () => {
    const names = (count: number) => mealSummary(mealFoods(LUNCH).slice(0, count));
    expect(names(1)).toEqual({ names: "Poulet", others: null });
    expect(names(2)).toEqual({ names: "Poulet, riz", others: null });
    expect(names(3)).toEqual({ names: "Poulet", others: "et 2 autres" });
    expect(names(4)).toEqual({ names: "Poulet", others: "et 3 autres" });
  });

  it("deux noms trop longs pour la ligne : le premier, et un compte, plutôt qu'un nom coupé", () => {
    const foods = mealFoods([
      row("Protéine en poudre", 120, 24),
      row("Boisson à l'avoine sans sucres", 90, 2),
    ]);
    expect(mealSummary(foods)).toEqual({ names: "Protéine en poudre", others: "et 1 autre" });
  });
});

describe("foodList — nommer un dîner", () => {
  const dinner = (...names: string[]) =>
    foodList(mealFoods(names.map((name, i) => row(name, 100, 50 - i))));

  it("cinq aliments se nomment tous, au-delà on compte les autres", () => {
    expect(dinner("Poulet", "Œufs", "Edamame", "Riz", "Harissa")).toBe(
      "Poulet, œufs, edamame, riz, harissa",
    );
    expect(dinner("Poulet", "Œufs", "Edamame", "Riz", "Harissa", "Kiwi")).toBe(
      "Poulet, œufs, edamame, riz et 2 autres",
    );
  });
});

describe("mealTotals et isProteinRich", () => {
  it("les totaux d'un repas, valeurs absentes comprises", () => {
    expect(mealTotals([row("Riz", 175, 3.5), row("Origan", null, null)])).toEqual({
      calories: 175,
      proteins: 3.5,
      carbs: 2,
      fats: 0,
    });
  });

  it("dix grammes de protéines suffisent, un dixième de moins non", () => {
    expect(isProteinRich({ proteins: 10 })).toBe(true);
    expect(isProteinRich({ proteins: 9.9 })).toBe(false);
    expect(isProteinRich({ proteins: null })).toBe(false);
  });
});

describe("fitsRemaining — un repas proposé et les calories qui restent", () => {
  it("il tient jusqu'à l'égalité, plus au-delà ni journée dépassée", () => {
    const snack = [row("Whey", 200, 30), row("Lait", 100, 10)];
    expect(fitsRemaining(snack, 300)).toBe(true);
    expect(fitsRemaining(snack, 299)).toBe(false);
    expect(fitsRemaining(snack, -50)).toBe(false);
  });

  it("sans objectif ou sans proposition, rien à déconseiller", () => {
    expect(fitsRemaining([row("Whey", 200, 30)], null)).toBe(true);
    expect(fitsRemaining([], 0)).toBe(true);
  });
});

describe("nextMealToLog — le seul bouton doré de l'écran", () => {
  const day = (...logged: MealSlug[]) =>
    MEAL_SLUGS.map((key) => ({ key, logged: logged.includes(key) }));

  it("le premier repas d'une journée vide", () => {
    expect(nextMealToLog(day())).toBe("petit-dej");
  });

  it("le suivant après le dernier noté : un repas sauté ne réclame plus rien", () => {
    expect(nextMealToLog(day("petit-dej", "dejeuner", "gouter"))).toBe("diner");
    expect(nextMealToLog(day("dejeuner"))).toBe("gouter");
  });

  it("plus rien après : le dernier oublié, avant un petit-déjeuner sauté ; puis rien", () => {
    expect(nextMealToLog(day("dejeuner", "gouter", "collation"))).toBe("diner");
    expect(nextMealToLog(day("dejeuner", "gouter", "diner", "collation"))).toBe("petit-dej");
    expect(nextMealToLog(day(...MEAL_SLUGS))).toBeNull();
  });
});
