import { resolveConsumedGrams } from "./weight";

// ─── Types partagés ────────────────────────────────────────────────────────────

export type MealPrefill = {
  name: string;
  meal: string;
  calories: string;
  proteins: string;
  carbs: string;
  fats: string;
};

export interface NutritionEntry {
  id: string;
  name: string | null;
  percentage_consumed: number | null;
  serving_count: number | null;
  base_calories: number | null;
  base_proteins: number | null;
  base_carbs: number | null;
  base_fats: number | null;
  calories: number | null;
  proteins: number | null;
  carbs: number | null;
  fats: number | null;
  consumed_quantity: number | null;
  consumed_unit: string | null;
  consumed_grams_per_unit: number | null;
}

// ─── Fonctions pures ───────────────────────────────────────────────────────────

/**
 * Badge de poids affiché sur une ligne du journal — toujours en grammes.
 * `null` si le poids réel est irrécupérable (lignes historiques ambiguës) :
 * on préfère ne rien afficher plutôt qu'une valeur fausse.
 */
export function getWeightBadge(entry: {
  consumed_quantity?: number | null;
  consumed_unit?: string | null;
  consumed_grams_per_unit?: number | null;
}): string | null {
  const grams = resolveConsumedGrams(entry);
  if (grams == null) return null;
  return `${Math.round(grams * 10) / 10} g`;
}
