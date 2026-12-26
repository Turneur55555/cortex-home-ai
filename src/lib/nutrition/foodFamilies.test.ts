import { describe, expect, it } from "vitest";
import { capitalizeFood, FOOD_FAMILIES, recognizeFood } from "./foodFamilies";

const shown = (name: string) => {
  const { family, label } = recognizeFood(name);
  return `${family} · ${capitalizeFood(label)}`;
};

describe("recognizeFood — la famille et le nom court d'un aliment du journal", () => {
  it.each([
    ["Beverages, MONSTER energy drink, low carb", "canette · Monster"],
    ["Café au lait Nescafé Dolce Gusto", "cafe · Café au lait"],
    ["GOLD STANDARD 100% WHEY PROTEIN POWDER DRINK MIX", "proteine · Whey"],
    ["Koro - Crispies aux protéines de pois", "cereales · Crispies"],
    ["Peanut butter Crunchy", "beurre-cacahuete · Peanut butter"],
    ["Beurre de cacahouète Prosiz", "beurre-cacahuete · Peanut butter"],
    ["Cacahuètes grillées en poudre (20 g)", "cacahuetes · Cacahuètes"],
    ["Blanc de poulet cru", "poulet · Poulet"],
    ["Viande de Kebab (poulet/dinde)", "poulet · Kebab"],
    ["Harissa (sauce au piment), préemballée", "piment · Harissa"],
    ["Fèves de soja edamame 100 g", "edamame · Edamame"],
    ["Lait écrémé, UHT", "lait · Lait"],
    ["Œuf entier", "oeuf · Œufs"],
    ["Soy Eggs (250 g)", "oeuf · Œufs"],
    ["Pains hamburger, maxi buns", "pain · Pain"],
  ])("%s", (name, expected) => {
    expect(shown(name)).toBe(expected);
  });

  it("un aliment composé prend la famille de ce qui le porte", () => {
    expect(shown("Saumon aux épices tandoori, riz noir et petits pois")).toBe("saumon · Saumon");
    expect(shown("Salade de poulet")).toBe("poulet · Poulet");
    expect(shown("Yaourt à la fraise")).toBe("yaourt · Yaourt");
    expect(shown("Pâte à tartiner chocolat noisette")).toBe("beurre-cacahuete · Pâte à tartiner");
    expect(shown("Boisson à l'amande")).toBe("lait · Boisson végétale");
  });

  it("les faux amis : bœuf et œuf, riz à sushi, tomates cerises, banane mûre, boulette frite", () => {
    expect(shown("Bœuf haché 15% MG, cuit")).toBe("viande · Bœuf");
    expect(shown("Riz à sushi")).toBe("riz · Riz");
    expect(shown("Sushi au riz")).toBe("poisson · Sushi");
    expect(recognizeFood("Tomates cerises").family).toBe("autre");
    expect(shown("Banane mûre")).toBe("banane · Banane");
    expect(recognizeFood("Boulette frite tunisienne").family).toBe("autre");
    expect(recognizeFood("Huile de cacahuète").family).toBe("autre");
    expect(recognizeFood("Salade de fruits").family).toBe("autre");
    expect(recognizeFood("Eggplant").family).toBe("autre");
  });

  it("un nom court s'écrit sans majuscule, sauf une marque", () => {
    expect(recognizeFood("Blanc de poulet cru").label).toBe("poulet");
    expect(recognizeFood("Beverages, MONSTER energy drink, low carb").label).toBe("Monster");
  });

  it("un aliment inconnu garde son nom, sans parenthèse, pourcentage ni mention de cuisson", () => {
    expect(shown("Tofu ferme bio 12% (Japon), barquette")).toBe("autre · Tofu ferme bio");
    expect(shown("Aubergine cuite")).toBe("autre · Aubergine");
    expect(shown("Crêpe (petite)")).toBe("autre · Crêpe");
    expect(shown("")).toBe("autre · Aliment");
    expect(recognizeFood(null)).toEqual({ family: "autre", label: "aliment" });
  });

  it("« autre » est une famille comme les autres : elle a son dessin", () => {
    expect(FOOD_FAMILIES).toContain("autre");
    expect(new Set(FOOD_FAMILIES).size).toBe(FOOD_FAMILIES.length);
  });
});
