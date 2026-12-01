// « Mes aliments » se remplit tout seul — zéro React, zéro réseau.
//
// Demande de Nathan (01/12/2026) : « je veux que chaque aliment saisi au
// moins deux fois soit enregistré dans mes aliments et sauvegardé ». Mesuré
// ce jour-là : ~120 aliments saisis au moins deux fois depuis juin, 12
// seulement dans « Mes aliments ».
//
// Règle : un aliment saisi au poids (g ou ml) au moins deux fois devient un
// aliment personnel (`food_custom_foods`, valeurs /100 g), sous son libellé le
// plus saisi, avec la médiane de ses valeurs et son poids habituel. Les
// variantes de nom d'un même aliment (« Harissa » / « Harissa (sauce au
// piment), préemballée ») et le même aliment cru/cuit sont regroupés ou
// séparés exactement comme pour l'ancrage de l'IA (`aiMealGrounding.ts`).
// Rien n'est créé deux fois : un aliment déjà présent dans « Mes aliments »
// (même nom, ou même identité et même état de cuisson) est laissé tel quel —
// ses valeurs, peut-être corrigées à la main, ne sont jamais écrasées.
//
// Un aliment saisi en portion (scoop, pot…) n'a pas de valeur /100 g : il
// n'est pas enregistré ici (les favoris et les repas enregistrés le couvrent).

import { buildKnownFoods, comparableName, groundingKey } from "./aiMealGrounding";
import { computeTypicalGrams, foodKey, type NutritionHistoryRow } from "./habits";

/** Ce qu'on insère dans `food_custom_foods` (valeurs pour 100 g). */
export interface CustomFoodDraft {
  name: string;
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
  default_serving_grams: number | null;
}

export const AUTO_SAVE_MIN_USES = 2;

/**
 * Aliments à ajouter à « Mes aliments » : saisis au moins deux fois au poids,
 * absents de la liste existante, jamais un nom déjà écarté (`skipNames`, par
 * exemple un aliment que le joueur a supprimé de « Mes aliments » sur cet
 * appareil). Du plus saisi au moins saisi.
 */
export function foodsToAutoSave(
  rows: ReadonlyArray<NutritionHistoryRow>,
  existing: ReadonlyArray<{ name: string }>,
  skipNames: ReadonlySet<string> = new Set(),
): CustomFoodDraft[] {
  const known = buildKnownFoods(rows, {
    limit: Number.POSITIVE_INFINITY,
    minUses: AUTO_SAVE_MIN_USES,
  });
  const existingNames = new Set(existing.map((e) => comparableName(e.name)));
  const existingKeys = new Set(existing.map((e) => groundingKey(e.name)).filter(Boolean));
  const typical = computeTypicalGrams(rows);

  const out: CustomFoodDraft[] = [];
  for (const food of known) {
    const name = comparableName(food.name);
    if (!name || existingNames.has(name) || skipNames.has(name)) continue;
    const key = groundingKey(food.name);
    if (key && existingKeys.has(key)) continue;
    existingNames.add(name);
    if (key) existingKeys.add(key);
    out.push({
      name: food.name,
      calories: food.kcal100,
      proteins: food.proteins100,
      carbs: food.carbs100,
      fats: food.fats100,
      default_serving_grams: typical.get(foodKey(food.name)) ?? null,
    });
  }
  return out;
}

/** Clé de mémoire locale d'un nom déjà enregistré automatiquement. */
export function autoSaveMemoryKey(name: string): string {
  return comparableName(name);
}
