// Montrer un repas : son aliment phare, ce qu'il contient, le prochain à noter — zéro React.
//
// L'aliment PHARE est le plus protéiné du repas : c'est l'objectif que le joueur rate, et c'est lui
// qui donne son dessin au repas (choix de Nathan sur maquettes, 26/12/2026).

import { groupBy } from "@/lib/groupBy";
import { capitalizeFood, recognizeFood, type FoodFamily } from "./foodFamilies";

/** À partir de là, un aliment porte le repas : sa case prend un contour doré. */
const PROTEIN_RICH_GRAMS = 10;

export const isProteinRich = (food: { proteins: number | null }) =>
  (food.proteins ?? 0) >= PROTEIN_RICH_GRAMS;

interface FoodRow {
  name: string | null;
  calories: number | null;
  proteins: number | null;
  carbs: number | null;
  fats: number | null;
}

/** Un aliment du repas, toutes ses lignes réunies (« Crispies » noté deux fois n'en fait qu'un). */
export interface MealFood {
  label: string;
  family: FoodFamily;
  calories: number;
  proteins: number;
}

type Weighed = { calories: number | null; proteins: number | null };

/** Le plus protéiné d'abord ; à égalité, le plus calorique. */
export const byProteins = (a: Weighed, b: Weighed) =>
  (b.proteins ?? 0) - (a.proteins ?? 0) || (b.calories ?? 0) - (a.calories ?? 0);

const total = (rows: readonly FoodRow[], field: "calories" | "proteins" | "carbs" | "fats") =>
  rows.reduce((sum, row) => sum + (row[field] ?? 0), 0);

export const mealTotals = (rows: readonly FoodRow[]) => ({
  calories: total(rows, "calories"),
  proteins: total(rows, "proteins"),
  carbs: total(rows, "carbs"),
  fats: total(rows, "fats"),
});

/** Les aliments d'un repas, le phare en tête. */
export function mealFoods(rows: readonly FoodRow[]): MealFood[] {
  return [...groupBy(rows, (row) => recognizeFood(row.name).label)]
    .map(([label, same]) => ({
      label,
      family: recognizeFood(same[0].name).family,
      calories: total(same, "calories"),
      proteins: total(same, "proteins"),
    }))
    .sort(byProteins);
}

/** Au-delà, deux noms ne tiennent pas sur la ligne d'un repas (iPhone, 402 px). */
const TWO_NAMES_LENGTH = 24;
const SHOWN_NAMES = 4;

const others = (count: number) => `et ${count} autre${count > 1 ? "s" : ""}`;

/**
 * « Poulet » et « et 3 autres », séparément : à l'étroit, le nom se raccourcit, jamais le compte.
 * Deux aliments se nomment tous les deux quand ils tiennent (« Café au lait, Monster »).
 */
export function mealSummary(foods: readonly MealFood[]): { names: string; others: string | null } {
  const all = foods.map((food) => food.label).join(", ");
  if (foods.length <= 1 || (foods.length === 2 && all.length <= TWO_NAMES_LENGTH))
    return { names: capitalizeFood(all), others: null };
  return { names: capitalizeFood(foods[0].label), others: others(foods.length - 1) };
}

/** « Poulet, œufs, edamame, riz » : de quoi reconnaître un dîner, sans jamais finir par « et 1 autre ». */
export function foodList(foods: readonly MealFood[]): string {
  const shown = foods.length > SHOWN_NAMES + 1 ? SHOWN_NAMES : foods.length;
  const names = foods.slice(0, shown).map((food) => food.label);
  const rest = foods.length - shown;
  return capitalizeFood(names.join(", ")) + (rest > 0 ? ` ${others(rest)}` : "");
}

/**
 * Le repas à noter ensuite : le premier vide après le dernier noté, sinon le dernier vide avant lui.
 * Un petit-déjeuner sauté ne réclame plus rien une fois le déjeuner noté, et passe après un dîner
 * oublié.
 */
export function nextMealToLog<K>(meals: ReadonlyArray<{ key: K; logged: boolean }>): K | null {
  const lastLogged = meals.map((meal) => meal.logged).lastIndexOf(true);
  const isEmpty = (meal: { logged: boolean }) => !meal.logged;
  const next = meals.slice(lastLogged + 1).find(isEmpty) ?? meals.filter(isEmpty).at(-1);
  return next?.key ?? null;
}

/**
 * Ce repas proposé tient-il dans les calories restantes ? Sans objectif, ou sans rien à proposer, oui :
 * il n'y a rien à déconseiller.
 */
export function fitsRemaining(
  offer: Parameters<typeof mealTotals>[0],
  remainingCalories: number | null,
): boolean {
  if (remainingCalories == null || offer.length === 0) return true;
  return mealTotals(offer).calories <= remainingCalories;
}
