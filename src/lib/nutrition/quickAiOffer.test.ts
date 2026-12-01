import { describe, expect, it } from "vitest";
import { DAY_COMPLETING_MEAL } from "./dayCompletion";
import { MEAL_SLUGS } from "./meals";
import { shouldOfferQuickAi } from "./quickAiOffer";

const today = "2026-12-01";
const dinner = DAY_COMPLETING_MEAL;

describe("shouldOfferQuickAi — le dîner en un geste", () => {
  it("le dîner du jour, à partir de 18 h seulement", () => {
    expect(shouldOfferQuickAi({ meal: dinner, date: today, today, hour: 17 })).toBe(false);
    expect(shouldOfferQuickAi({ meal: dinner, date: today, today, hour: 18 })).toBe(true);
    expect(shouldOfferQuickAi({ meal: dinner, date: today, today, hour: 23 })).toBe(true);
  });

  it("le dîner resté vide d'un jour passé, à toute heure", () => {
    expect(shouldOfferQuickAi({ meal: dinner, date: "2026-11-30", today, hour: 9 })).toBe(true);
  });

  it("jamais un jour futur ni un autre repas", () => {
    expect(shouldOfferQuickAi({ meal: dinner, date: "2026-12-02", today, hour: 21 })).toBe(false);
    for (const meal of MEAL_SLUGS.filter((m) => m !== dinner)) {
      expect(shouldOfferQuickAi({ meal, date: today, today, hour: 21 })).toBe(false);
    }
  });
});
