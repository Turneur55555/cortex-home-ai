/**
 * « DANS TON ASSIETTE » : CE QU'ON MANGE VRAIMENT SUR UNE PÉRIODE, EN PUR.
 *
 * Logique PURE (zéro React, zéro réseau, zéro couleur).
 *
 * ── Le panier ──
 * Les six aliments qui pèsent le plus, et la boisson la plus fréquente. Un aliment noté une seule fois sans son poids
 * n'a pas de total juste : il se compte en fois.
 *
 * ── D'où viennent les calories ──
 * Les six aliments qui en apportent le plus, puis un constat vérifiable : un aliment très dense, comparé à un autre dont
 * on a mangé bien plus lourd pour moins de calories.
 */

import { groupBy } from "@/lib/groupBy";
import { recognizeFood, type FoodFamily } from "./foodFamilies";
import type { NutritionHistoryRow } from "./habits";
import { resolveConsumedGrams } from "./weight";

export type PlateRow = Pick<
  NutritionHistoryRow,
  "name" | "calories" | "consumed_quantity" | "consumed_unit" | "consumed_grams_per_unit"
>;

export interface PlateFood {
  label: string;
  family: FoodFamily;
  calories: number;
  /** `null` dès qu'une prise n'a pas de poids : un total partiel tromperait. */
  grams: number | null;
  times: number;
}

export interface Plate {
  /** Du plus lourd au plus léger. */
  solids: PlateFood[];
  drink: PlateFood | null;
  /** D'où viennent les calories, la plus grosse part d'abord. */
  sources: PlateFood[];
  /** `food` apporte plus de calories que `than`, mangé en bien plus grande quantité. */
  dense: { food: PlateFood; than: PlateFood } | null;
}

const BASKET_SOLIDS = 6;
const SOURCES = 6;
/** Pour 100 g : au-delà, une petite quantité pèse lourd dans la journée (oléagineux, chocolat, beurre). */
const DENSE_KCAL = 400;
/** L'aliment comparé doit être nettement plus lourd, sinon la phrase n'apprend rien. */
const MUCH_HEAVIER = 2;

/** Une canette se note « 100 g » ou sans poids : seul le nombre est juste. */
const COUNTED: ReadonlySet<FoodFamily> = new Set(["canette"]);
const LIQUIDS: ReadonlySet<FoodFamily> = new Set(["biere", "cafe", "eau", "jus", "lait", "vin"]);
const isDrink = ({ family }: PlateFood) => COUNTED.has(family) || LIQUIDS.has(family);

function foodsOf(rows: readonly PlateRow[]): PlateFood[] {
  return [...groupBy(rows, (row) => recognizeFood(row.name).label)].map(([label, same]) => {
    const { family } = recognizeFood(same[0].name);
    const weights = same.map(resolveConsumedGrams);
    return {
      label,
      family,
      calories: same.reduce((sum, row) => sum + (row.calories ?? 0), 0),
      grams:
        COUNTED.has(family) || weights.includes(null)
          ? null
          : weights.reduce<number>((sum, grams) => sum + (grams ?? 0), 0),
      times: same.length,
    };
  });
}

const byCalories = (a: PlateFood, b: PlateFood) => b.calories - a.calories;

export function buildPlate(rows: readonly PlateRow[]): Plate {
  const foods = foodsOf(rows).sort(byCalories);
  const [drink = null] = foods.filter(isDrink).sort((a, b) => b.times - a.times);
  const solids = foods
    .filter((food) => !isDrink(food))
    // Les tris sont stables : à poids égal, le plus fréquent, puis le plus calorique.
    .sort((a, b) => (b.grams ?? 0) - (a.grams ?? 0) || b.times - a.times)
    .slice(0, BASKET_SOLIDS);

  const sources = foods.filter(({ calories }) => calories > 0).slice(0, SOURCES);
  const food = sources.find(
    ({ grams, calories }) => grams !== null && grams > 0 && (calories / grams) * 100 >= DENSE_KCAL,
  );
  const than =
    food &&
    foods.find(
      ({ grams, calories }) =>
        grams !== null && grams >= MUCH_HEAVIER * (food.grams ?? 0) && calories < food.calories,
    );
  return { solids, drink, sources, dense: food && than ? { food, than } : null };
}

/** « d'œufs », « de riz ». Le h de harissa et de haricots s'aspire, pas celui d'huile. */
export const ofFood = (label: string) =>
  /^(?:[aeiouàâäéèêëîïôöùûüœæ]|hu|herbe)/i.test(label) ? `d'${label}` : `de ${label}`;

const oneDecimal = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

/** « 3,9 kg » et « de poulet », « 25 fois » et « Monster » : le chiffre en grand, le nom dessous. */
export function plateAmount({ label, family, grams, times }: PlateFood): {
  amount: string;
  name: string;
} {
  if (grams === null) return { amount: `${times} fois`, name: label };
  const [small, large] = LIQUIDS.has(family) ? ["ml", "L"] : ["g", "kg"];
  return {
    amount:
      grams < 1000
        ? `${Math.round(grams).toLocaleString("fr-FR")} ${small}`
        : `${oneDecimal(grams / 1000)} ${large}`,
    name: ofFood(label),
  };
}
