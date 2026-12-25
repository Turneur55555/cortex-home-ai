import { describe, expect, it } from "vitest";
import {
  clampAutomaticProteinTarget,
  computeMacroStrategy,
  macrosAligned,
  macrosNeedRealignment,
  MACRO_STRATEGY_COEFFICIENTS,
  type MacroStrategyInput,
  type MacroStrategyResult,
} from "./macroStrategy";

const base = (overrides: Partial<MacroStrategyInput>): MacroStrategyInput => ({
  calories: 2500,
  bodyWeightKg: 80,
  goal: "maintenance",
  ...overrides,
});

function macroCaloriesOf(p: number, c: number, f: number): number {
  return Math.round(p * 4 + c * 4 + f * 9);
}

describe("computeMacroStrategy — protéines", () => {
  it("fat_loss → apport protéique le plus élevé des 3 objectifs", () => {
    const fatLoss = computeMacroStrategy(base({ goal: "fat_loss" }));
    const maintenance = computeMacroStrategy(base({ goal: "maintenance" }));
    const muscleGain = computeMacroStrategy(base({ goal: "muscle_gain" }));
    expect(fatLoss.proteinsG!).toBeGreaterThan(maintenance.proteinsG!);
    expect(muscleGain.proteinsG!).toBeGreaterThan(maintenance.proteinsG!);
    expect(fatLoss.proteinsG!).toBeGreaterThanOrEqual(muscleGain.proteinsG!);
  });

  it("maintenance → apport protéique intermédiaire adapté au maintien", () => {
    expect(computeMacroStrategy(base({ goal: "maintenance" })).proteinsG).toBe(145);
  });

  it("muscle_gain → apport suffisant pour l'hypertrophie", () => {
    expect(computeMacroStrategy(base({ goal: "muscle_gain" })).proteinsG).toBe(160);
  });

  it("différents poids produisent des protéines différentes (relatif au poids)", () => {
    const light = computeMacroStrategy(base({ bodyWeightKg: 60 }));
    const heavy = computeMacroStrategy(base({ bodyWeightKg: 100 }));
    expect(heavy.proteinsG!).toBeGreaterThan(light.proteinsG!);
  });

  it("calories différentes avec le même poids → protéines stables (pas mécaniquement liées aux calories)", () => {
    const low = computeMacroStrategy(base({ calories: 2000 }));
    const high = computeMacroStrategy(base({ calories: 2500 }));
    // Exemple du brief : 2000→2500 kcal ne doit pas faire 150→188g de
    // protéines pour un même poids/objectif.
    expect(low.proteinsG).toBe(high.proteinsG);
  });

  it("poids très élevé — protéines plafonnées via BODYWEIGHT_CAP_KG, pas de valeur aberrante", () => {
    const result = computeMacroStrategy(base({ bodyWeightKg: 250, calories: 4000 }));
    const cappedExpected =
      MACRO_STRATEGY_COEFFICIENTS.BODYWEIGHT_CAP_KG *
      MACRO_STRATEGY_COEFFICIENTS.PROTEIN_G_PER_KG.maintenance;
    expect(result.proteinsG!).toBeLessThanOrEqual(cappedExpected + 5);
    expect(result.limitReasons).not.toEqual([]);
  });

  it("poids faible — protéines cohérentes, pas de plancher artificiel absurde", () => {
    const result = computeMacroStrategy(base({ bodyWeightKg: 45, calories: 1800 }));
    expect(result.proteinsG!).toBeGreaterThan(0);
    expect(result.proteinsG!).toBeLessThan(150);
  });

  it("données invalides (poids NaN) → aucune protéine fabriquée", () => {
    const result = computeMacroStrategy(base({ bodyWeightKg: Number.NaN }));
    expect(result.proteinsG).toBeNull();
    expect(result.limitReasons).not.toEqual([]);
  });
});

describe("computeMacroStrategy — lipides", () => {
  it("minimum respecté en enveloppe confortable", () => {
    const result = computeMacroStrategy(base({ calories: 3000, bodyWeightKg: 70 }));
    const floorFromWeight = 70 * MACRO_STRATEGY_COEFFICIENTS.FAT_G_PER_KG_MIN;
    expect(result.fatsG!).toBeGreaterThanOrEqual(floorFromWeight - 5);
  });

  it("différents poids → planchers lipides différents", () => {
    const light = computeMacroStrategy(base({ bodyWeightKg: 55, calories: 3000 }));
    const heavy = computeMacroStrategy(base({ bodyWeightKg: 95, calories: 3000 }));
    expect(heavy.fatsG!).toBeGreaterThan(light.fatsG!);
  });

  it("différents objectifs n'affectent pas directement le plancher lipides (basé sur poids/calories, pas l'objectif)", () => {
    const fatLoss = computeMacroStrategy(base({ goal: "fat_loss", calories: 3000 }));
    const muscleGain = computeMacroStrategy(base({ goal: "muscle_gain", calories: 3000 }));
    expect(fatLoss.fatsG).toBe(muscleGain.fatsG);
  });

  it("enveloppe calorique confortable — lipides à leur cible, jamais réduits", () => {
    const result = computeMacroStrategy(base({ calories: 3500, bodyWeightKg: 70 }));
    expect(result.limitReasons).toEqual([]);
  });

  it("enveloppe calorique contrainte — lipides réduits sous leur cible, signalé", () => {
    const result = computeMacroStrategy(
      base({ calories: 1300, bodyWeightKg: 100, goal: "fat_loss" }),
    );
    expect(result.limitReasons).not.toEqual([]);
    expect(result.limitReasons.some((r) => r.includes("Lipides"))).toBe(true);
  });
});

describe("computeMacroStrategy — glucides", () => {
  it("calcul du restant après protéines + lipides", () => {
    const result = computeMacroStrategy(base({ calories: 2500, bodyWeightKg: 80 }));
    const proteinCal = result.proteinsG! * 4;
    const fatCal = result.fatsG! * 9;
    const expectedCarbsApprox = (2500 - proteinCal - fatCal) / 4;
    expect(Math.abs(result.carbsG! - expectedCarbsApprox)).toBeLessThan(10);
  });

  it("jamais négatifs, même en enveloppe extrêmement faible", () => {
    const result = computeMacroStrategy(
      base({ calories: 900, bodyWeightKg: 90, goal: "fat_loss" }),
    );
    expect(result.carbsG!).toBeGreaterThanOrEqual(0);
  });

  it("enveloppe élevée → glucides généreux", () => {
    const result = computeMacroStrategy(
      base({ calories: 4000, bodyWeightKg: 75, goal: "muscle_gain" }),
    );
    expect(result.carbsG!).toBeGreaterThan(200);
  });

  it("enveloppe faible → glucides réduits voire nuls", () => {
    const result = computeMacroStrategy(
      base({ calories: 1200, bodyWeightKg: 100, goal: "fat_loss" }),
    );
    expect(result.carbsG!).toBeLessThan(50);
  });

  it("ajustement après arrondi reste cohérent (multiple de 5)", () => {
    const result = computeMacroStrategy(base({ calories: 2137, bodyWeightKg: 73 }));
    expect(result.carbsG! % 5).toBe(0);
    expect(result.proteinsG! % 5).toBe(0);
    expect(result.fatsG! % 5).toBe(0);
  });
});

describe("computeMacroStrategy — enveloppe calorique impossible (exemple du brief)", () => {
  it("protéines 200g + lipides 80g visés sur 1200 kcal (1520 kcal) → jamais de glucides négatifs", () => {
    // ~91 kg à 2.2 g/kg (fat_loss) ≈ 200g de protéines visées.
    const result = computeMacroStrategy(
      base({ calories: 1200, bodyWeightKg: 91, goal: "fat_loss" }),
    );
    expect(result.carbsG).not.toBeLessThan(0);
    expect(result.carbsG).toBe(0);
    expect(result.limitReasons).not.toEqual([]);
    expect(result.limitReasons.length).toBeGreaterThan(0);
  });

  it("cas extrême : même les protéines seules dépassent l'enveloppe", () => {
    const result = computeMacroStrategy(
      base({ calories: 500, bodyWeightKg: 90, goal: "fat_loss" }),
    );
    expect(result.fatsG).toBe(0);
    expect(result.carbsG).toBe(0);
    expect(result.limitReasons).not.toEqual([]);
    expect(result.limitReasons.some((r) => r.includes("extrême"))).toBe(true);
  });
});

describe("computeMacroStrategy — cohérence calorique", () => {
  it("P×4 + C×4 + L×9 reste dans la tolérance de l'objectif calorique", () => {
    const result = computeMacroStrategy(base({ calories: 2500, bodyWeightKg: 80 }));
    const total = macroCaloriesOf(result.proteinsG!, result.carbsG!, result.fatsG!);
    expect(Math.abs(total - 2500)).toBeLessThanOrEqual(
      MACRO_STRATEGY_COEFFICIENTS.CALORIE_TOLERANCE_KCAL,
    );
  });
});

describe("computeMacroStrategy — changement de calories à poids/objectif identiques", () => {
  it("protéines stables, lipides suivent la stratégie, l'écart absorbé par les glucides", () => {
    const low = computeMacroStrategy(
      base({ calories: 2000, bodyWeightKg: 80, goal: "maintenance" }),
    );
    const high = computeMacroStrategy(
      base({ calories: 2500, bodyWeightKg: 80, goal: "maintenance" }),
    );
    expect(low.proteinsG).toBe(high.proteinsG);
    // Les lipides peuvent augmenter légèrement si le plancher % calories
    // dépasse le plancher g/kg à haute enveloppe, mais jamais de façon
    // disproportionnée par rapport aux glucides.
    const carbsDelta = high.carbsG! - low.carbsG!;
    const fatDelta = high.fatsG! - low.fatsG!;
    expect(carbsDelta).toBeGreaterThan(0);
    expect(carbsDelta).toBeGreaterThan(fatDelta);
  });
});

describe("macrosAligned — macros actives vs recommandation", () => {
  const rec = computeMacroStrategy(base({}));
  const active = { proteins: rec.proteinsG, carbs: rec.carbsG, fats: rec.fatsG };

  it("vrai seulement quand les trois valent la recommandation, au dixième de gramme", () => {
    expect(macrosAligned(active, rec)).toBe(true);
    expect(macrosAligned({ ...active, fats: rec.fatsG! + 0.04 }, rec)).toBe(true);
    expect(macrosAligned({ ...active, fats: rec.fatsG! + 0.4 }, rec)).toBe(false);
    expect(macrosAligned({ ...active, carbs: rec.carbsG! - 50 }, rec)).toBe(false);
  });

  it("macro absente ou recommandation indisponible → jamais aligné", () => {
    expect(macrosAligned({ ...active, proteins: null }, rec)).toBe(false);
    expect(macrosAligned(active, computeMacroStrategy(base({ calories: null })))).toBe(false);
  });
});

describe("computeMacroStrategy — robustesse", () => {
  it("NaN dans les calories → non exploitable", () => {
    const result = computeMacroStrategy(base({ calories: Number.NaN }));
    expect(result.proteinsG).toBeNull();
    expect(result.limitReasons).not.toEqual([]);
  });

  it("Infinity dans le poids → non exploitable", () => {
    const result = computeMacroStrategy(base({ bodyWeightKg: Number.POSITIVE_INFINITY }));
    expect(result.proteinsG).toBeNull();
  });

  it("valeurs négatives → non exploitables", () => {
    expect(computeMacroStrategy(base({ calories: -500 })).proteinsG).toBeNull();
    expect(computeMacroStrategy(base({ bodyWeightKg: -70 })).proteinsG).toBeNull();
  });

  it("calories nulles (0) → non exploitables", () => {
    const result = computeMacroStrategy(base({ calories: 0 }));
    expect(result.proteinsG).toBeNull();
    expect(result.limitReasons[0]).toMatch(/calorique/i);
  });

  it("poids nul (0) → non exploitable", () => {
    const result = computeMacroStrategy(base({ bodyWeightKg: 0 }));
    expect(result.proteinsG).toBeNull();
    expect(result.limitReasons[0]).toMatch(/poids/i);
  });

  it("objectif invalide → non exploitable", () => {
    const result = computeMacroStrategy(
      base({ goal: "bulk" as unknown as MacroStrategyInput["goal"] }),
    );
    expect(result.proteinsG).toBeNull();
    expect(result.limitReasons).not.toEqual([]);
  });

  it("enveloppe calorique très faible ne plante pas et reste non négative", () => {
    expect(() => computeMacroStrategy(base({ calories: 200, bodyWeightKg: 90 }))).not.toThrow();
    const result = computeMacroStrategy(base({ calories: 200, bodyWeightKg: 90 }));
    expect(result.proteinsG!).toBeGreaterThanOrEqual(0);
    expect(result.fatsG!).toBeGreaterThanOrEqual(0);
    expect(result.carbsG!).toBeGreaterThanOrEqual(0);
  });

  it("enveloppe calorique très forte ne plante pas", () => {
    expect(() => computeMacroStrategy(base({ calories: 8000, bodyWeightKg: 110 }))).not.toThrow();
    const result = computeMacroStrategy(base({ calories: 8000, bodyWeightKg: 110 }));
    expect(result.limitReasons).toEqual([]);
  });
});

describe("computeMacroStrategy — autonomie Cortex-native", () => {
  it("fonctionne uniquement à partir de calories/poids/objectif Cortex, sans source externe", () => {
    const result = computeMacroStrategy(base({}));
    expect(result.proteinsG).not.toBeNull();
    expect(result.carbsG).not.toBeNull();
    expect(result.fatsG).not.toBeNull();
  });
});

describe("computeMacroStrategy — simulation d'une autre enveloppe calorique", () => {
  it("appeler la même fonction avec des calories hypothétiques simule une autre enveloppe (§2 du brief)", () => {
    const active = computeMacroStrategy(base({ calories: 2200 }));
    const simulated = computeMacroStrategy(base({ calories: 2600 }));
    expect(simulated.calorieTarget).toBe(2600);
    expect(active.calorieTarget).toBe(2200);
    expect(simulated.carbsG).not.toBe(active.carbsG);
  });
});

// =========================================================================
// Phase 5B — Verrous (§41 du brief : aucun lock / P / C / F / P+G / P+L /
// G+L / P+G+L / locks compatibles / locks incompatibles / valeur 0 / valeur
// invalide).
// =========================================================================

describe("computeMacroStrategy — verrous individuels", () => {
  it("aucun verrou → comportement strictement identique à Phase 5A (non-régression)", () => {
    const withoutLockFields = computeMacroStrategy(base({}));
    const withNullLocks = computeMacroStrategy(
      base({ lockedProteinsG: null, lockedCarbsG: null, lockedFatsG: null }),
    );
    expect(withNullLocks).toEqual(withoutLockFields);
  });

  it("protéines verrouillées → valeur figée exacte, non recalculée", () => {
    const result = computeMacroStrategy(base({ lockedProteinsG: 160 }));
    expect(result.proteinsG).toBe(160);
    expect(result.allMacrosLocked).toBe(false);
  });

  it("glucides verrouillés → valeur figée exacte", () => {
    const result = computeMacroStrategy(base({ lockedCarbsG: 220 }));
    expect(result.carbsG).toBe(220);
  });

  it("lipides verrouillés → valeur figée exacte", () => {
    const result = computeMacroStrategy(base({ lockedFatsG: 65 }));
    expect(result.fatsG).toBe(65);
  });

  it("protéines + glucides verrouillés → lipides absorbent le budget restant", () => {
    const result = computeMacroStrategy(
      base({ calories: 2200, lockedProteinsG: 160, lockedCarbsG: 200 }),
    );
    expect(result.proteinsG).toBe(160);
    expect(result.carbsG).toBe(200);
    expect(result.fatsG).not.toBeNull();
    expect(result.fatsG!).toBeGreaterThanOrEqual(0);
  });

  it("protéines + lipides verrouillés → glucides = calories restantes", () => {
    const result = computeMacroStrategy(
      base({ calories: 2200, lockedProteinsG: 160, lockedFatsG: 65 }),
    );
    expect(result.proteinsG).toBe(160);
    expect(result.fatsG).toBe(65);
    const remaining = 2200 - 160 * 4 - 65 * 9;
    expect(result.carbsG).toBeCloseTo(Math.round(remaining / 4 / 5) * 5, 0);
  });

  it("glucides + lipides verrouillés → protéines calculées sur le budget restant", () => {
    const result = computeMacroStrategy(
      base({ calories: 2200, lockedCarbsG: 200, lockedFatsG: 65 }),
    );
    expect(result.carbsG).toBe(200);
    expect(result.fatsG).toBe(65);
    expect(result.proteinsG).not.toBeNull();
  });

  it("les trois macros verrouillées → allMacrosLocked, valeurs inchangées, aucun calcul", () => {
    const result = computeMacroStrategy(
      base({ calories: 2200, lockedProteinsG: 160, lockedCarbsG: 220, lockedFatsG: 65 }),
    );
    expect(result.allMacrosLocked).toBe(true);
    expect(result.proteinsG).toBe(160);
    expect(result.carbsG).toBe(220);
    expect(result.fatsG).toBe(65);
  });

  it("les trois macros verrouillées mais incohérentes avec l'objectif calorique → signalé, jamais corrigé", () => {
    const result = computeMacroStrategy(
      base({ calories: 1200, lockedProteinsG: 160, lockedCarbsG: 220, lockedFatsG: 65 }),
    );
    expect(result.allMacrosLocked).toBe(true);
    expect(result.proteinsG).toBe(160);
    expect(result.carbsG).toBe(220);
    expect(result.fatsG).toBe(65);
    expect(result.limitReasons).not.toEqual([]);
  });

  it("locks compatibles (somme < enveloppe) → répartition normale, aucune limitation liée aux locks", () => {
    const result = computeMacroStrategy(
      base({ calories: 2500, lockedProteinsG: 100, lockedFatsG: 50 }),
    );
    expect(result.locksIncompatible).toBe(false);
  });

  it("§14/§15 — locks incompatibles : calories dépassées par les locks seuls → bloqué, jamais réduit", () => {
    const incompatible = computeMacroStrategy(
      base({ calories: 1500, lockedProteinsG: 200, lockedFatsG: 100 }),
    );
    expect(incompatible.locksIncompatible).toBe(true);
    expect(incompatible.limitReasons).not.toEqual([]);
    expect(incompatible.proteinsG).toBe(200); // jamais réduit
    expect(incompatible.fatsG).toBe(100); // jamais réduit
    expect(incompatible.carbsG).toBe(0); // non verrouillé, ne peut pas être négatif
  });

  it("§14 — locks compatibles : glucides = exactement les calories restantes", () => {
    const result = computeMacroStrategy(
      base({ calories: 1800, lockedProteinsG: 200, lockedFatsG: 100 }),
    );
    expect(result.locksIncompatible).toBe(false);
    expect(result.proteinsG).toBe(200);
    expect(result.fatsG).toBe(100);
    // 1800 - 800 - 900 = 100 kcal restants → 25 g de glucides.
    expect(result.carbsG).toBe(25);
  });

  it("valeur verrouillée 0 g est acceptée (schéma l'autorise)", () => {
    const result = computeMacroStrategy(base({ calories: 2200, lockedFatsG: 0 }));
    expect(result.fatsG).toBe(0);
    expect(result.allMacrosLocked).toBe(false);
  });

  it("valeur verrouillée invalide (négative/NaN/Infinity) → traitée comme non verrouillée", () => {
    const negative = computeMacroStrategy(base({ lockedProteinsG: -10 }));
    const nan = computeMacroStrategy(base({ lockedCarbsG: NaN }));
    const infinite = computeMacroStrategy(base({ lockedFatsG: Infinity }));
    const noLock = computeMacroStrategy(base({}));
    expect(negative.proteinsG).toBe(noLock.proteinsG);
    expect(nan.carbsG).toBe(noLock.carbsG);
    expect(infinite.fatsG).toBe(noLock.fatsG);
  });

  it("§11 — protéines verrouillées à 160 g restent exactement 160 g quel que soit le reste", () => {
    const result = computeMacroStrategy(
      base({ calories: 2200, bodyWeightKg: 95, goal: "fat_loss", lockedProteinsG: 160 }),
    );
    expect(result.proteinsG).toBe(160);
  });

  it("§38 — hausse calorique avec protéines verrouillées : protéines strictement identiques, absorption par le reste", () => {
    const before = computeMacroStrategy(
      base({ calories: 2000, bodyWeightKg: 81, lockedProteinsG: 160 }),
    );
    const after = computeMacroStrategy(
      base({ calories: 2200, bodyWeightKg: 81, lockedProteinsG: 160 }),
    );
    expect(before.proteinsG).toBe(160);
    expect(after.proteinsG).toBe(160);
    // La différence calorique est absorbée par les macros non verrouillées.
    const beforeNonProteinCal = before.carbsG! * 4 + before.fatsG! * 9;
    const afterNonProteinCal = after.carbsG! * 4 + after.fatsG! * 9;
    expect(afterNonProteinCal).toBeGreaterThan(beforeNonProteinCal);
  });

  it("jamais de macro négative, même dans les cas verrouillés impossibles", () => {
    const result = computeMacroStrategy(
      base({ calories: 500, lockedProteinsG: 300, lockedFatsG: 100 }),
    );
    expect(result.proteinsG!).toBeGreaterThanOrEqual(0);
    expect(result.carbsG!).toBeGreaterThanOrEqual(0);
    expect(result.fatsG!).toBeGreaterThanOrEqual(0);
  });

  it("cohérence énergétique P×4+G×4+L×9 respectée sur les valeurs verrouillées + calculées", () => {
    const result = computeMacroStrategy(base({ calories: 2200, lockedProteinsG: 160 }));
    const total = macroCaloriesOf(result.proteinsG!, result.carbsG!, result.fatsG!);
    expect(Math.abs(total - 2200)).toBeLessThanOrEqual(
      MACRO_STRATEGY_COEFFICIENTS.CALORIE_TOLERANCE_KCAL,
    );
  });
});

// =========================================================================
// Phase 5B — Mode automatique (§43/§44/§45 du brief).
// =========================================================================

type Macro = "proteins" | "carbs" | "fats";
const recommendedAt = (overrides: Partial<MacroStrategyInput>) =>
  computeMacroStrategy(base(overrides));
/** Macros actives égales à la recommandation, sauf écart demandé. */
const activeMacros = (
  recommended: MacroStrategyResult,
  gaps: Partial<Record<Macro, number>> = {},
) => ({
  proteins: recommended.proteinsG! + (gaps.proteins ?? 0),
  carbs: recommended.carbsG! + (gaps.carbs ?? 0),
  fats: recommended.fatsG! + (gaps.fats ?? 0),
});

describe("macrosNeedRealignment", () => {
  const recommended = recommendedAt({ calories: 2200 });

  it("écart réel en automatique → à réaligner, jamais en manuel", () => {
    const current = activeMacros(recommended, { proteins: -20 });
    expect(macrosNeedRealignment("automatic", recommended, current)).toBe(true);
    expect(macrosNeedRealignment("manual", recommended, current)).toBe(false);
  });

  it("déjà aligné, au gramme près → aucune écriture (§27)", () => {
    expect(macrosNeedRealignment("automatic", recommended, activeMacros(recommended))).toBe(false);
    const typed = activeMacros(recommended, { proteins: 0.4, carbs: -0.4 });
    expect(macrosNeedRealignment("automatic", recommended, typed)).toBe(false);
  });

  it("recommandation indisponible → non", () => {
    const none = { proteins: null, carbs: null, fats: null };
    expect(macrosNeedRealignment("automatic", recommendedAt({ calories: null }), none)).toBe(false);
  });

  it("aucune macro active → à réaligner", () => {
    const none = { proteins: null, carbs: null, fats: null };
    expect(macrosNeedRealignment("automatic", recommended, none)).toBe(true);
  });

  it("toutes les macros verrouillées, ou verrous au-delà de l'enveloppe → non", () => {
    const current = { proteins: 100, carbs: 100, fats: 100 };
    const allLocked = { calories: 2200, lockedProteinsG: 160, lockedCarbsG: 220, lockedFatsG: 65 };
    expect(macrosNeedRealignment("automatic", recommendedAt(allLocked), current)).toBe(false);
    const incompatible = { calories: 1500, lockedProteinsG: 200, lockedFatsG: 100 };
    expect(macrosNeedRealignment("automatic", recommendedAt(incompatible), current)).toBe(false);
  });

  it("§45 — la recommandation à appliquer respecte les verrous", () => {
    const locked = recommendedAt({ calories: 2400, lockedCarbsG: 220, lockedFatsG: 65 });
    expect([locked.carbsG, locked.fatsG]).toEqual([220, 65]);
    const current = activeMacros(locked, { proteins: -15 });
    expect(macrosNeedRealignment("automatic", locked, current)).toBe(true);
  });
});

// ---------------------------------------------------------------------
// Phase 7 — `proteinTargetOverrideG` (composition corporelle → protéines)
// ---------------------------------------------------------------------

describe("computeMacroStrategy — proteinTargetOverrideG (Phase 7)", () => {
  it("§31 — non-régression : override absent → résultat identique à Phase 5/6 (chemin non verrouillé)", () => {
    const withoutOverride = computeMacroStrategy(base({}));
    const withUndefined = computeMacroStrategy(base({ proteinTargetOverrideG: undefined }));
    const withNull = computeMacroStrategy(base({ proteinTargetOverrideG: null }));
    expect(withUndefined).toEqual(withoutOverride);
    expect(withNull).toEqual(withoutOverride);
    expect(withoutOverride.proteinBasis).toBe("body_weight");
  });

  it("§31 — non-régression : override absent → résultat identique à Phase 5B (chemin verrouillé)", () => {
    const withoutOverride = computeMacroStrategy(base({ lockedCarbsG: 200 }));
    const withNull = computeMacroStrategy(
      base({ lockedCarbsG: 200, proteinTargetOverrideG: null }),
    );
    expect(withNull).toEqual(withoutOverride);
    expect(withoutOverride.proteinBasis).toBe("body_weight");
  });

  it("override valide et protéines non verrouillées → utilisé à la place de poids×coefficient, proteinBasis = lean_mass", () => {
    const withOverride = computeMacroStrategy(base({ proteinTargetOverrideG: 180 }));
    expect(withOverride.proteinsG).toBe(180);
    expect(withOverride.proteinBasis).toBe("lean_mass");
  });

  it("override + protéines verrouillées → le verrou gagne, override totalement ignoré, proteinBasis reste body_weight", () => {
    const withOverride = computeMacroStrategy(
      base({ lockedProteinsG: 150, proteinTargetOverrideG: 999 }),
    );
    expect(withOverride.proteinsG).toBe(150);
    expect(withOverride.proteinBasis).toBe("body_weight");
  });

  it("override + un AUTRE verrou actif (carbs) → override toujours appliqué à l'étape protéines non verrouillée", () => {
    const result = computeMacroStrategy(base({ lockedCarbsG: 150, proteinTargetOverrideG: 170 }));
    expect(result.proteinsG).toBe(170);
    expect(result.carbsG).toBe(150);
    expect(result.proteinBasis).toBe("lean_mass");
  });

  it("override respecte le reste du pipeline : lipides/glucides recalculés cohérence énergétique conservée", () => {
    const result = computeMacroStrategy(base({ calories: 2500, proteinTargetOverrideG: 175 }));
    expect(result.proteinsG).toBe(175);
    const totalCalories = macroCaloriesOf(result.proteinsG!, result.carbsG!, result.fatsG!);
    expect(Math.abs(totalCalories - 2500)).toBeLessThanOrEqual(
      MACRO_STRATEGY_COEFFICIENTS.CALORIE_TOLERANCE_KCAL,
    );
  });

  it("override négatif/NaN/Infinity → ignoré, repli silencieux sur le poids corporel (comportement Phase 5 inchangé)", () => {
    const baseline = computeMacroStrategy(base({}));
    for (const invalid of [-10, NaN, Infinity, -Infinity]) {
      const result = computeMacroStrategy(base({ proteinTargetOverrideG: invalid }));
      expect(result.proteinsG).toBe(baseline.proteinsG);
      expect(result.proteinBasis).toBe("body_weight");
    }
  });

  it("override = 0 est une valeur valide (masse maigre nulle en théorie) → utilisée telle quelle", () => {
    const result = computeMacroStrategy(base({ proteinTargetOverrideG: 0 }));
    expect(result.proteinsG).toBe(0);
    expect(result.proteinBasis).toBe("lean_mass");
  });

  it("§9/§41 — cas extrême : override dépasse l'enveloppe calorique à lui seul → tout part en protéines, comme le chemin poids total", () => {
    const result = computeMacroStrategy(base({ calories: 800, proteinTargetOverrideG: 400 }));
    expect(result.proteinsG).toBe(200); // 800 kcal / 4 kcal/g
    expect(result.fatsG).toBe(0);
    expect(result.carbsG).toBe(0);
    expect(result.limitReasons).not.toEqual([]);
  });
});

describe("clampAutomaticProteinTarget — garde-fou automatique (§24/§41 du brief Phase 7)", () => {
  it("écart déjà sous le plafond → valeur brute inchangée", () => {
    expect(clampAutomaticProteinTarget(140, 130)).toBe(140);
  });

  it("écart au-dessus du plafond (hausse) → plafonné à currentProteinsG + MAX_AUTO_PROTEIN_ADJUSTMENT_STEP_G", () => {
    // Scénario extrême du brief (§41) : 120 g actif, recommandation brute 190 g.
    const clamped = clampAutomaticProteinTarget(190, 120);
    expect(clamped).toBe(120 + MACRO_STRATEGY_COEFFICIENTS.MAX_AUTO_PROTEIN_ADJUSTMENT_STEP_G);
    expect(clamped).toBe(150);
  });

  it("écart au-dessus du plafond (baisse) → plafonné à currentProteinsG - MAX_AUTO_PROTEIN_ADJUSTMENT_STEP_G", () => {
    const clamped = clampAutomaticProteinTarget(50, 120);
    expect(clamped).toBe(120 - MACRO_STRATEGY_COEFFICIENTS.MAX_AUTO_PROTEIN_ADJUSTMENT_STEP_G);
    expect(clamped).toBe(90);
  });

  it("borne basse jamais négative même avec un plafond agressif et une valeur actuelle faible", () => {
    expect(clampAutomaticProteinTarget(-50, 10)).toBe(0);
  });

  it("currentProteinsG null/NaN → aucune valeur active à protéger, la cible brute est retournée telle quelle", () => {
    expect(clampAutomaticProteinTarget(190, null)).toBe(190);
    expect(clampAutomaticProteinTarget(190, NaN)).toBe(190);
  });
});
