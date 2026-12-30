import { describe, expect, it } from "vitest";
import { foodMacros, fridgeEntry } from "./fridge";
import {
  MAX_ON_PLATE,
  TAG,
  placePhoto,
  placeTags,
  platePlaces,
  readTyped,
  seenFromAi,
  seenFromLabel,
  seenFromProduct,
  spotIn,
} from "./viewfinder";

const tofu = { name: "Tofu grillé", grams: 140, calories: 238, proteins: 20, carbs: 4, fats: 16 };

describe("ce que l'IA a vu devient un aliment à noter", () => {
  it("garde le poids et la place, et ramène ses valeurs à 100 g", () => {
    const [food] = seenFromAi([{ ...tofu, x: 500, y: 420 }], "ai_photo");
    expect(food).toMatchObject({
      name: "Tofu grillé",
      family: "tofu",
      grams: 140,
      source: "ai_photo",
      spot: { x: 500, y: 420 },
      values: null,
    });
    expect(food.base.calories).toBe(170);
    expect(foodMacros(food).calories).toBe(238);
  });

  it("changer le poids fait suivre les calories, jusque dans le journal", () => {
    const [food] = seenFromAi([tofu], "ai_photo");
    const entry = fridgeEntry({ ...food, grams: 70 });
    expect(entry).toMatchObject({
      calories: 119,
      base_calories: 170,
      consumed_quantity: 70,
      consumed_unit: "g",
      entry_source: "ai_photo",
    });
  });

  it("prend les valeurs exactes du journal ou de la table quand elles existent", () => {
    const per100 = { calories: 76, proteins: 2.8, carbs: 7.2, fats: 2.8 };
    const [food] = seenFromAi(
      [{ ...tofu, name: "Harissa", grams: 35, calories: 27, groundedBy: "journal", per100 }],
      "ai_voice",
    );
    expect(food.base).toEqual(per100);
    expect(food.values).toBe("journal");
    expect(food.spot).toBeNull();
  });

  it("sans poids, garde les valeurs de la portion", () => {
    const [food] = seenFromAi([{ ...tofu, grams: 0 }], "ai_voice");
    expect(food.grams).toBeNull();
    expect(fridgeEntry(food)).toMatchObject({ calories: 238, consumed_quantity: null });
  });

  it("une valeur délirante ne sort jamais de ce que la base accepte", () => {
    const [food] = seenFromAi(
      [{ name: "", grams: 900_000, calories: 1e9, proteins: 1e9, carbs: Number.NaN, fats: 0 }],
      "ai_photo",
    );
    const entry = fridgeEntry(food);
    expect(entry.name).toBe("Aliment");
    expect(entry.calories).toBeLessThanOrEqual(10_000);
    expect(entry.proteins).toBeLessThanOrEqual(1000);
    expect(entry.carbs).toBe(0);
  });
});

describe("un produit", () => {
  it("scanné : ses valeurs, à la portion du fabricant, sinon 100 g", () => {
    const skyr = { name: "Skyr", calories: 57, proteins: 10, carbs: 4, fats: 0.2 };
    const id = "5f0c1c52-6d0f-4a55-9a4e-1b1f6a6d1f00";
    expect(
      seenFromProduct({ ...skyr, id, source: "icortex", default_serving: { grams: 140 } }, "123"),
    ).toMatchObject({ grams: 140, source: "barcode", foodId: id, values: "product", code: "123" });
    expect(seenFromProduct(skyr, "123")).toMatchObject({ grams: 100, foodId: null });
  });

  it("lu sur son étiquette", () => {
    const label = {
      name: null,
      brand: null,
      serving_grams: 15,
      kcal100: 539,
      proteins100: 6.3,
      carbs100: 57.5,
      fats100: 30.9,
    };
    const food = seenFromLabel(label);
    expect(food).toMatchObject({ name: "Produit", grams: 15, source: "ai_photo", values: "label" });
    expect(foodMacros(food).calories).toBe(81);
    expect(seenFromLabel(label, "3017620422003").source).toBe("barcode");
  });
});

describe("la ligne du bas : un repas décrit, ou un code-barres tapé", () => {
  it("reconnaît un code-barres, même avec des espaces", () => {
    expect(readTyped("3 017620 422003")).toEqual({ code: "3017620422003" });
    expect(readTyped("96385074")).toEqual({ code: "96385074" });
  });
  it("le reste est un repas, sauf trois fois rien", () => {
    expect(readTyped(" 100 g de saumon ")).toEqual({ meal: "100 g de saumon" });
    expect(readTyped("1234")).toEqual({ meal: "1234" });
    expect(readTyped(" x ")).toBeNull();
  });
});

describe("la photo à l'écran", () => {
  const stage = { width: 400, height: 640 };
  it("remplit l'écran quand elle en a presque la forme", () => {
    const box = placePhoto({ width: 1080, height: 1920 }, stage);
    expect(box.width).toBeCloseTo(400);
    expect(box.height).toBeGreaterThan(640);
    expect(box.top).toBeLessThan(0);
  });
  it("couchée, elle se montre entière", () => {
    const box = placePhoto({ width: 1920, height: 1080 }, stage);
    expect(box).toMatchObject({ width: 400, left: 0 });
    expect(box.height).toBeCloseTo(225);
  });
  it("un point de la photo suit sa place à l'écran", () => {
    const box = { left: 0, top: 200, width: 400, height: 225 };
    expect(spotIn({ x: 500, y: 1000 }, box)).toEqual({ x: 200, y: 425 });
  });
});

describe("les étiquettes sur l'image", () => {
  const free = { top: 70, bottom: 560 };
  const overlaps = (tags: ReturnType<typeof placeTags>) =>
    tags.some((a) =>
      tags.some((b) => a !== b && a.side === b.side && Math.abs(a.top - b.top) < TAG.height),
    );

  it("se posent du côté de leur aliment, reliées à lui", () => {
    const tags = placeTags(
      [
        { id: "a", x: 90, y: 200 },
        { id: "b", x: 330, y: 430 },
      ],
      400,
      free,
    );
    expect(tags.find((t) => t.id === "a")).toMatchObject({
      side: "left",
      line: { x2: 90, y2: 200 },
    });
    expect(tags.find((t) => t.id === "b")?.side).toBe("right");
  });

  it("ne se chevauchent jamais, même toutes au même endroit, et restent dans l'image", () => {
    const pile = Array.from({ length: 30 }, (_, i) => ({ id: String(i), x: 60 + i, y: 300 }));
    const tags = placeTags(pile, 400, free);
    expect(tags.length).toBeGreaterThan(12);
    expect(overlaps(tags)).toBe(false);
    for (const { top } of tags) {
      expect(top).toBeGreaterThanOrEqual(free.top);
      expect(top + TAG.height).toBeLessThanOrEqual(free.bottom);
    }
  });

  it("quand la place manque, les plus importants gardent la leur", () => {
    const spots = Array.from({ length: 6 }, (_, i) => ({ id: String(i), x: 40 * i, y: 100 }));
    const tags = placeTags(spots, 400, { top: 0, bottom: 100 });
    expect(tags.map((t) => t.id).sort()).toEqual(["0", "1", "2", "3"]);
  });

  it("aucune place : aucune étiquette", () => {
    expect(placeTags([{ id: "a", x: 1, y: 1 }], 400, { top: 100, bottom: 60 })).toEqual([]);
  });
});

describe("l'assiette dessinée", () => {
  it("donne une place à chacun, dans l'assiette, jusqu'à huit", () => {
    for (let count = 0; count <= 12; count++) {
      const places = platePlaces(count);
      expect(places).toHaveLength(Math.min(count, MAX_ON_PLATE));
      for (const { x, y, size } of places)
        expect(Math.hypot(x - 0.5, y - 0.5) + size / 2).toBeLessThan(0.52);
    }
  });
});
