import { describe, expect, it } from "vitest";
import type { NutritionHistoryRow } from "./habits";
import {
  applyAiItemEdit,
  buildKnownFoods,
  cookingState,
  defaultSavedMealName,
  findKnownFood,
  groundAiItems,
  knownFoodsPayload,
  rescaleMacrosForGrams,
  resolveAnalyzedMeal,
  type AiMealItem,
  type KnownFood,
} from "./aiMealGrounding";

/** Ligne du journal saisie au poids (base_* = valeurs /100 g). */
function row(
  date: string,
  name: string,
  grams: number,
  per100: [number, number, number, number],
  createdAt = "12:00:00",
  unit: string | null = "g",
): NutritionHistoryRow {
  const [k, p, c, f] = per100;
  return {
    date,
    meal: "dejeuner",
    name,
    created_at: `${date}T${createdAt}Z`,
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

// Valeurs réelles du journal (novembre 2026).
const POULET: [number, number, number, number] = [165, 31, 0, 3.6];
const RIZ_CRU: [number, number, number, number] = [350, 7, 77.7, 0.6];
const HARISSA_LIB: [number, number, number, number] = [76, 2.8, 7.2, 2.8];
const HARISSA_IA: [number, number, number, number] = [35, 1.5, 2.5, 0.8];

const HISTORY: NutritionHistoryRow[] = [
  row("2026-11-01", "Poulet (blanc cuit)", 150, POULET),
  row("2026-11-02", "Poulet (blanc cuit)", 150, POULET),
  row("2026-11-03", "Poulet (blanc cuit)", 150, POULET),
  row("2026-11-04", "Poulet (blanc cuit)", 150, POULET),
  row("2026-11-01", "Riz blanc, cru", 30, RIZ_CRU),
  row("2026-11-02", "Riz blanc, cru", 30, RIZ_CRU),
  row("2026-11-03", "Riz blanc, cru", 30, RIZ_CRU),
  row("2026-11-03", "Harissa (sauce au piment), préemballée", 50, HARISSA_LIB),
  row("2026-11-04", "Harissa (sauce au piment), préemballée", 50, HARISSA_LIB),
  row("2026-11-05", "Harissa", 50, HARISSA_IA, "21:25:00"),
  // Saisi une seule fois : pas encore un aliment du joueur.
  row("2026-11-07", "Ramen végétarien", 800, [76, 2.6, 14.4, 0.6]),
];

describe("buildKnownFoods", () => {
  it("garde un aliment par identité, sous son libellé le plus saisi, du plus saisi au moins saisi", () => {
    const known = buildKnownFoods(HISTORY);
    // Poulet 4 saisies ; harissa et riz 3 chacun → la plus récente d'abord.
    expect(known.map((k) => k.name)).toEqual([
      "Poulet (blanc cuit)",
      "Harissa (sauce au piment), préemballée",
      "Riz blanc, cru",
    ]);
    const harissa = known[1];
    // Deux libellés de la même harissa : le plus saisi gagne, avec SES valeurs.
    expect(harissa.uses).toBe(3);
    expect(harissa.kcal100).toBe(76);
  });

  it("ignore un aliment saisi une seule fois, une portion hors grammes et une valeur impossible", () => {
    const rows = [
      row("2026-11-01", "Whey", 1, [400, 80, 8, 6], "08:00:00", "scoop"),
      row("2026-11-02", "Whey", 1, [400, 80, 8, 6], "08:00:00", "scoop"),
      row("2026-11-01", "Erreur", 100, [500, 90, 60, 10]),
      row("2026-11-02", "Erreur", 100, [500, 90, 60, 10]),
      row("2026-11-02", "Ramen végétarien", 800, [76, 2.6, 14.4, 0.6]),
    ];
    expect(buildKnownFoods(rows)).toEqual([]);
  });

  it("sépare le même aliment cru et cuit", () => {
    const rows = [
      ...HISTORY,
      row("2026-11-04", "Riz blanc cuit", 180, [130, 2.7, 28, 0.3]),
      row("2026-11-05", "Riz blanc cuit", 180, [130, 2.7, 28, 0.3]),
    ];
    const names = buildKnownFoods(rows).map((k) => k.name);
    expect(names).toContain("Riz blanc, cru");
    expect(names).toContain("Riz blanc cuit");
  });

  it("respecte le plafond de la liste", () => {
    expect(buildKnownFoods(HISTORY, { limit: 1 })).toHaveLength(1);
  });

  it("n'envoie que le nom et les valeurs /100 g", () => {
    const [first] = knownFoodsPayload(buildKnownFoods(HISTORY));
    expect(first).toEqual({
      name: "Poulet (blanc cuit)",
      kcal100: 165,
      proteins100: 31,
      carbs100: 0,
      fats100: 3.6,
    });
  });
});

describe("cookingState", () => {
  it("lit l'état de cuisson dans le nom", () => {
    expect(cookingState("Riz blanc, cru")).toBe("raw");
    expect(cookingState("Patate douce cuite")).toBe("cooked");
    expect(cookingState("Edamame, frozen, prepared")).toBe("cooked");
    expect(cookingState("Harissa")).toBe("unspecified");
  });
});

describe("findKnownFood", () => {
  const known = buildKnownFoods(HISTORY);

  it("reconnaît le nom exact, aux accents et à la ponctuation près", () => {
    expect(findKnownFood("poulet (blanc cuit)", known)?.name).toBe("Poulet (blanc cuit)");
    expect(findKnownFood("Harissa (sauce au piment) preemballee", known)?.name).toBe(
      "Harissa (sauce au piment), préemballée",
    );
  });

  it("reconnaît la même identité au même état de cuisson", () => {
    expect(findKnownFood("Harissa", known)?.name).toBe("Harissa (sauce au piment), préemballée");
  });

  it("ne rapproche jamais un aliment sans état d'un aliment cru ou cuit", () => {
    // « Riz » sur une assiette est cuit : 350 kcal/100 g de riz cru tripleraient le repas.
    expect(findKnownFood("Riz", known)).toBeNull();
    expect(findKnownFood("Riz blanc", known)).toBeNull();
    expect(findKnownFood("Riz blanc cuit", known)).toBeNull();
    expect(findKnownFood("Poulet", known)).toBeNull();
  });

  it("ne rapproche rien d'un aliment inconnu", () => {
    expect(findKnownFood("Boulette frite tunisienne", known)).toBeNull();
    expect(findKnownFood("", known)).toBeNull();
  });
});

describe("groundAiItems", () => {
  const known = buildKnownFoods(HISTORY);

  it("recalcule nom et macros depuis le journal, au poids estimé par l'IA", () => {
    const items: AiMealItem[] = [
      { name: "Harissa", grams: 50, calories: 18, proteins: 0.8, carbs: 1.3, fats: 0.4 },
      { name: "Poulet (blanc cuit)", grams: 200, calories: 300, proteins: 50, carbs: 0, fats: 9 },
      {
        name: "Boulette frite tunisienne",
        grams: 100,
        calories: 280,
        proteins: 15,
        carbs: 20,
        fats: 15,
      },
    ];
    const [harissa, poulet, boulette] = groundAiItems(items, known);
    expect(harissa).toEqual({
      name: "Harissa (sauce au piment), préemballée",
      grams: 50,
      calories: 38,
      proteins: 1.4,
      carbs: 3.6,
      fats: 1.4,
      groundedOn: "Harissa (sauce au piment), préemballée",
      groundedBy: "journal",
    });
    expect(poulet.calories).toBe(330);
    expect(poulet.proteins).toBe(62);
    expect(poulet.groundedOn).toBe("Poulet (blanc cuit)");
    // Inconnu : l'estimation de l'IA est gardée, sans marque d'ancrage.
    expect(boulette).toEqual(items[2]);
  });

  it("laisse tel quel un aliment sans poids", () => {
    const items: AiMealItem[] = [
      { name: "Harissa", grams: 0, calories: 18, proteins: 0.8, carbs: 1.3, fats: 0.4 },
    ];
    expect(groundAiItems(items, known)).toEqual(items);
  });

  it("ne fait rien sans aliments connus", () => {
    const items: AiMealItem[] = [
      { name: "Poulet", grams: 150, calories: 248, proteins: 46.5, carbs: 0, fats: 5.4 },
    ];
    expect(groundAiItems(items, [])).toEqual(items);
  });
});

describe("révision d'un aliment proposé", () => {
  const poulet: AiMealItem = {
    name: "Poulet",
    grams: 150,
    calories: 248,
    proteins: 46.5,
    carbs: 0,
    fats: 5.4,
  };

  it("rescaleMacrosForGrams garde la densité", () => {
    expect(rescaleMacrosForGrams(poulet, 200)).toEqual({
      calories: 331,
      proteins: 62,
      carbs: 0,
      fats: 7.2,
    });
    expect(rescaleMacrosForGrams(poulet, 0)).toBeNull();
    expect(rescaleMacrosForGrams({ ...poulet, grams: 0 }, 200)).toBeNull();
  });

  it("poids seul corrigé → les macros suivent le poids (sinon base_* /100 g faux)", () => {
    const next = applyAiItemEdit(poulet, {
      name: "Poulet",
      grams: 200,
      calories: 248,
      proteins: 46.5,
      carbs: 0,
      fats: 5.4,
    });
    expect(next).toEqual({
      name: "Poulet",
      grams: 200,
      calories: 331,
      proteins: 62,
      carbs: 0,
      fats: 7.2,
    });
    // La densité enregistrée reste celle de l'aliment : 165 kcal/100 g, pas 124.
    expect(Math.round((next.calories / next.grams) * 100)).toBe(166);
  });

  it("macros corrigées par le joueur → gardées telles quelles", () => {
    const next = applyAiItemEdit(poulet, {
      name: "Poulet",
      grams: 200,
      calories: 300,
      proteins: 60,
      carbs: 0,
      fats: 6,
    });
    expect(next).toEqual({
      name: "Poulet",
      grams: 200,
      calories: 300,
      proteins: 60,
      carbs: 0,
      fats: 6,
    });
  });

  it("valeurs vides → 0, nom vide → « Aliment », bornes de la base appliquées", () => {
    const next = applyAiItemEdit(poulet, {
      name: "  ",
      grams: null,
      calories: 99999,
      proteins: null,
      carbs: -3,
      fats: 2,
    });
    expect(next).toEqual({
      name: "Aliment",
      grams: 0,
      calories: 10000,
      proteins: 0,
      carbs: 0,
      fats: 2,
    });
  });

  it("garde l'ancrage au journal tant que le nom ne change pas", () => {
    const grounded: AiMealItem = {
      ...poulet,
      name: "Poulet (blanc cuit)",
      groundedOn: "Poulet (blanc cuit)",
    };
    const sameName = applyAiItemEdit(grounded, {
      name: "Poulet (blanc cuit)",
      grams: 100,
      calories: grounded.calories,
      proteins: grounded.proteins,
      carbs: grounded.carbs,
      fats: grounded.fats,
    });
    expect(sameName.groundedOn).toBe("Poulet (blanc cuit)");
    const renamed = applyAiItemEdit(grounded, {
      name: "Dinde",
      grams: 150,
      calories: grounded.calories,
      proteins: grounded.proteins,
      carbs: grounded.carbs,
      fats: grounded.fats,
    });
    expect(renamed.groundedOn).toBeUndefined();
  });
});

describe("resolveAnalyzedMeal", () => {
  it("le créneau ouvert gagne, puis l'IA si on lui fait confiance, puis l'heure", () => {
    expect(
      resolveAnalyzedMeal({
        fromSlot: "diner",
        aiGuess: "dejeuner",
        byHour: "gouter",
        trustAiGuess: true,
      }),
    ).toBe("diner");
    expect(
      resolveAnalyzedMeal({
        fromSlot: null,
        aiGuess: "dejeuner",
        byHour: "diner",
        trustAiGuess: true,
      }),
    ).toBe("dejeuner");
    // Une photo ne dit rien de l'heure du repas : l'heure gagne sur la devinette du modèle.
    expect(
      resolveAnalyzedMeal({
        fromSlot: null,
        aiGuess: "dejeuner",
        byHour: "diner",
        trustAiGuess: false,
      }),
    ).toBe("diner");
  });
});

describe("contrat", () => {
  it("un aliment connu porte des valeurs finies", () => {
    const known: KnownFood[] = buildKnownFoods(HISTORY);
    for (const k of known) {
      for (const v of [k.kcal100, k.proteins100, k.carbs100, k.fats100]) {
        expect(Number.isFinite(v)).toBe(true);
      }
    }
  });
});

describe("defaultSavedMealName", () => {
  it("les deux aliments les plus caloriques, noms courts", () => {
    expect(
      defaultSavedMealName([
        { name: "Œufs", grams: 110, calories: 162, proteins: 14, carbs: 1, fats: 11 },
        { name: "Ramen végétarien", grams: 800, calories: 608, proteins: 20, carbs: 115, fats: 5 },
        { name: "Tofu ferme", grams: 75, calories: 80, proteins: 8, carbs: 2, fats: 5 },
      ]),
    ).toBe("Ramen végétarien + Œufs");
    expect(
      defaultSavedMealName([
        {
          name: "Harissa (sauce au piment), préemballée",
          grams: 50,
          calories: 38,
          proteins: 1,
          carbs: 4,
          fats: 1,
        },
      ]),
    ).toBe("Harissa");
    expect(defaultSavedMealName([])).toBe("Mon repas");
  });
});

describe("groundAiItems — table CIQUAL", () => {
  const catalog = {
    food_id: "f-patate",
    name: "Patate douce, cuite",
    kcal100: 79.1,
    proteins100: 1.4,
    carbs100: 16.3,
    fats100: 0.2,
  };

  it("un aliment inconnu du journal prend les valeurs CIQUAL choisies par le serveur", () => {
    const [item] = groundAiItems(
      [
        {
          name: "Patate douce",
          grams: 300,
          calories: 258,
          proteins: 4.8,
          carbs: 60.3,
          fats: 0.3,
          catalog,
        },
      ],
      [],
    );
    expect(item).toEqual({
      name: "Patate douce, cuite",
      grams: 300,
      calories: 237,
      proteins: 4.2,
      carbs: 48.9,
      fats: 0.6,
      groundedOn: "Patate douce, cuite",
      groundedBy: "catalog",
      foodId: "f-patate",
    });
  });

  it("ton journal passe avant le catalogue", () => {
    const known = buildKnownFoods(HISTORY);
    const [item] = groundAiItems(
      [{ name: "Harissa", grams: 50, calories: 18, proteins: 0.8, carbs: 1.3, fats: 0.4, catalog }],
      known,
    );
    expect(item.groundedBy).toBe("journal");
    expect(item.foodId).toBeUndefined();
    expect("catalog" in item).toBe(false);
  });

  it("une valeur CIQUAL impossible est ignorée", () => {
    const [item] = groundAiItems(
      [
        {
          name: "X",
          grams: 100,
          calories: 10,
          proteins: 0,
          carbs: 0,
          fats: 0,
          catalog: { ...catalog, kcal100: 0 },
        },
      ],
      [],
    );
    expect(item.groundedBy).toBeUndefined();
    expect(item.calories).toBe(10);
  });
});
