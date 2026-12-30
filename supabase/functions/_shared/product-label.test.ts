import { describe, expect, it } from "vitest";
import { sanitizeMealItem } from "./meal-items.ts";
import { labelAsItem, sanitizeLabel } from "./product-label.ts";

const SKYR = {
  name: "Skyr nature",
  brand: "Siggi's",
  serving_grams: 140,
  kcal100: 57,
  proteins100: 10,
  carbs100: 4,
  fats100: 0.2,
};

describe("sanitizeLabel — recopier une étiquette, jamais l'inventer", () => {
  it("garde les valeurs imprimées", () => {
    expect(sanitizeLabel(SKYR)).toEqual(SKYR);
  });

  it("sans nom ni portion sur la photo, le dit", () => {
    const { name: _n, brand: _b, serving_grams: _s, ...values } = SKYR;
    expect(sanitizeLabel(values)).toEqual({
      ...values,
      name: null,
      brand: null,
      serving_grams: null,
    });
  });

  it("reconnaît la colonne des kJ lue à la place des kcal", () => {
    // Beurre de cacahuète : 2 590 kJ, soit 619 kcal.
    const label = sanitizeLabel({ kcal100: 2590, proteins100: 25, carbs100: 13, fats100: 50 });
    expect(label?.kcal100).toBeCloseTo(619, 0);
  });

  it("une boisson sans rien, ou de l'alcool, ne passe pas pour des kJ", () => {
    const none = { proteins100: 0, carbs100: 0, fats100: 0 };
    expect(sanitizeLabel({ ...none, kcal100: 4 })?.kcal100).toBe(4);
    expect(sanitizeLabel({ ...none, kcal100: 83, carbs100: 2.6 })?.kcal100).toBe(83);
  });

  it("une étiquette qui ne tient pas debout est refusée", () => {
    expect(sanitizeLabel(null)).toBeNull();
    expect(sanitizeLabel({ ...SKYR, kcal100: undefined })).toBeNull();
    expect(sanitizeLabel({ ...SKYR, proteins100: 80, carbs100: 40 })).toBeNull();
    expect(sanitizeLabel({ ...SKYR, kcal100: -5 })).toBeNull();
  });

  it("devient un aliment : la portion imprimée, sinon 100 g", () => {
    expect(labelAsItem(SKYR)).toMatchObject({ name: "Skyr nature", grams: 140, calories: 79.8 });
    expect(labelAsItem({ ...SKYR, serving_grams: null, name: null })).toMatchObject({
      name: "Produit",
      grams: 100,
      calories: 57,
    });
  });
});

describe("sanitizeMealItem — la place sur la photo", () => {
  const food = { name: "Riz", grams: 100, calories: 130, proteins: 3, carbs: 28, fats: 0 };
  it("garde un point entier", () => {
    expect(sanitizeMealItem({ ...food, x: 412.4, y: 0 })).toMatchObject({ x: 412, y: 0 });
  });
  it("une moitié de point, ou un point hors de la photo, ne situe rien", () => {
    expect(sanitizeMealItem({ ...food, x: 412 })).not.toHaveProperty("x");
    expect(sanitizeMealItem({ ...food, x: 412, y: 1300 })).not.toHaveProperty("y");
    expect(sanitizeMealItem(food)).not.toHaveProperty("x");
  });
});
