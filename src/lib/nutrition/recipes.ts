/** Recettes — domaine pur (zéro React, zéro couleur). */

export interface MacroTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

const num = (v: number | null | undefined): number =>
  v != null && Number.isFinite(v) && v > 0 ? v : 0;
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Macros d'un nombre arbitraire de portions consommées (ex. planning repas). */
export function scaleServings(
  perServingMacros: MacroTotals,
  servings: number | null | undefined,
): MacroTotals {
  const s = num(servings);
  return {
    calories: r1(perServingMacros.calories * s),
    protein: r1(perServingMacros.protein * s),
    carbs: r1(perServingMacros.carbs * s),
    fat: r1(perServingMacros.fat * s),
  };
}
