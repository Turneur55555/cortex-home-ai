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

  it("le premier mot dit le plat entier", () => {
    const families: Record<string, string> = {
      "Pizza au saumon": "pizza",
      "Tarte au saumon": "plat",
      "Tarte aux pommes": "gateau",
      "Soupe de poisson": "soupe",
      "Sauce tomate": "sauce",
      "Jus d'orange": "jus",
      "Pain aux céréales": "pain",
      "Pain au chocolat": "viennoiserie",
      "Chocolat noir aux noisettes": "chocolat",
      "Crème dessert au café": "dessert",
      "Pâtes fraîches aux œufs": "pates",
      "Pâte brisée": "farine",
      "Courge spaghetti": "courge",
      "Noix de Saint-Jacques": "coquillage",
      "Steak de soja": "tofu",
      "Pommes de terre noisette": "pomme-de-terre",
      "Saucisse de volaille": "saucisse",
      "Eau-de-vie": "vin",
    };
    for (const [name, family] of Object.entries(families))
      expect([name, recognizeFood(name).family]).toEqual([name, family]);
  });

  it("les aliments les plus courants ont tous leur dessin", () => {
    const common =
      "Mozzarella|Emmental râpé|Camembert|Comté|Beurre doux|Crème fraîche|Tomate|Pomme|Poire|Orange|" +
      "Clémentine|Citron|Pêche|Abricot|Mangue|Ananas|Melon|Pastèque|Champignon de Paris|Brocoli|" +
      "Chou-fleur|Courgette|Concombre|Aubergine|Poivron rouge|Oignon|Ail|Maïs doux|Potiron|Olive noire|" +
      "Lentilles|Pois chiches|Haricots rouges|Houmous|Spaghetti|Lasagnes|Couscous|Quinoa|Hamburger|" +
      "Sandwich jambon beurre|Ketchup|Mayonnaise|Moutarde|Huile d'olive|Cookie|Croissant|Brioche|Crêpe|" +
      "Gaufre|Bonbon|Barre protéinée|Confiture de fraise|Miel|Compote de pomme|Eau minérale|Vin rouge|" +
      "Bière|Tofu|Crabe|Moules|Merguez|Saucisson|Cabillaud|Truite|Sel|Sucre|Farine de blé|Graines de chia|" +
      "Betterave|Radis|Ratatouille|Cassoulet|Quiche lorraine|Persil|Endive|Asperge|Poireau|Frites|Chips|" +
      "Cheese|Bread|Pasta|Apple|Rice|Beans|Tuna|Milk|Beef|Mushrooms|Tomato|Cucumber|Coffee";
    const missing = common.split("|").filter((name) => recognizeFood(name).family === "autre");
    expect(missing).toEqual([]);
  });

  it("les faux amis : bœuf et œuf, riz à sushi, tomates cerises, banane mûre, boulette frite", () => {
    expect(shown("Bœuf haché 15% MG, cuit")).toBe("viande · Bœuf");
    expect(shown("Riz à sushi")).toBe("riz · Riz");
    expect(shown("Sushi au riz")).toBe("poisson · Sushi");
    expect(recognizeFood("Tomates cerises").family).toBe("tomate");
    expect(shown("Banane mûre")).toBe("banane · Banane");
    expect(recognizeFood("Boulette frite tunisienne").family).toBe("autre");
    expect(recognizeFood("Huile de cacahuète").family).toBe("huile");
    expect(recognizeFood("Salade de fruits").family).toBe("autre");
    expect(recognizeFood("Eggplant").family).toBe("aubergine");
  });

  it("les algues ont leur dessin, pas celui des herbes ni de la salade", () => {
    expect(shown("Wakame séché")).toBe("algue · Wakame séché");
    expect(recognizeFood("Salade d'algues").family).toBe("algue");
    expect(recognizeFood("Laitue de mer").family).toBe("algue");
    expect(recognizeFood("Laitue").family).toBe("salade");
    expect(recognizeFood("Persil").family).toBe("herbes");
  });

  it("le foie gras a son dessin, pas celui du steak", () => {
    expect(shown("Foie gras de canard")).toBe("foie-gras · Foie gras");
    expect(recognizeFood("Foie de veau").family).toBe("viande");
  });

  it("les ingrédients d'une recette ont leur dessin", () => {
    const shownAs: Record<string, string> = {
      "Feuilles de riz": "riz · Feuilles de riz",
      "Feuille d'algue nori": "algue · Feuille d'algue nori",
      "Flocons de piment rouge": "piment · Piment",
      Jalapeños: "piment · Jalapeños",
      "Pico de gallo": "tomate · Pico de gallo",
      "Pignons de pin grillés": "cacahuetes · Pignons de pin grillés",
      "Poudre d'oignon": "oignon · Poudre d'oignon",
      "Crème de balsamique": "sauce · Crème de balsamique",
      "Assaisonnement italien": "epice · Assaisonnement italien",
      "Arôme vanille": "epice · Arôme vanille",
      "Flocons d'avoine": "cereales · Céréales",
    };
    for (const [name, expected] of Object.entries(shownAs))
      expect([name, shown(name)]).toEqual([name, expected]);
  });

  it("la mayonnaise a son dessin, pas le flacon de ketchup", () => {
    expect(shown("Mayonnaise allégée")).toBe("mayonnaise · Mayonnaise allégée");
    expect(recognizeFood("Sauce mayonnaise").family).toBe("mayonnaise");
    expect(recognizeFood("Aïoli").family).toBe("mayonnaise");
    expect(recognizeFood("Sauce tomate").family).toBe("sauce");
    expect(recognizeFood("Mayonnaise au piment").family).toBe("piment");
    expect(recognizeFood("Oeufs mayonnaise").family).toBe("oeuf");
  });

  it("un nom court s'écrit sans majuscule, sauf une marque", () => {
    expect(recognizeFood("Blanc de poulet cru").label).toBe("poulet");
    expect(recognizeFood("Beverages, MONSTER energy drink, low carb").label).toBe("Monster");
  });

  it("un aliment inconnu garde son nom, sans parenthèse, pourcentage ni mention de cuisson", () => {
    expect(shown("Rhubarbe rose bio 12% (Japon), barquette")).toBe("autre · Rhubarbe rose bio");
    expect(shown("Salsifis cuits")).toBe("autre · Salsifis");
    expect(shown("Crêpe (petite)")).toBe("crepe · Crêpe");
    expect(shown("")).toBe("autre · Aliment");
    expect(recognizeFood(null)).toEqual({ family: "autre", label: "aliment" });
  });

  it("« autre » est une famille comme les autres : elle a son dessin", () => {
    expect(FOOD_FAMILIES).toContain("autre");
    expect(new Set(FOOD_FAMILIES).size).toBe(FOOD_FAMILIES.length);
  });
});
