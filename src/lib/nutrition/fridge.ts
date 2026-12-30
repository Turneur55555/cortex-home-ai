// « Le frigo » : ce que le joueur mange, rangé par étagère, et ses plats en boîtes — zéro React, zéro réseau.
//
// Choisi par Nathan sur trois maquettes (29/12/2026). En décembre, treize aliments font 81 % de ses saisies
// et 25 déjeuners et dîners sur 33 sont le même plat, à un légume près : le frigo part de là. Rien n'est
// stocké, tout se déduit du journal. Un aliment laissé de côté deux mois quitte son étagère et se retrouve
// par la recherche.

import { addDaysYMD } from "@/lib/dates";
import { groupBy } from "@/lib/groupBy";
import type { FoodSuggestion } from "@/services/foodSuggestion";
import { capitalizeFood, recognizeFood, type FoodFamily } from "./foodFamilies";
import { computeTypicalGrams, foodKey, type NutritionHistoryRow } from "./habits";
import { byProteins } from "./mealFoods";
import { MAX_CALORIES, MAX_MACRO, type MealSlug } from "./meals";
import { calculateNutritionFromGrams, resolveConsumedGrams } from "./weight";

const SHELF_DAYS = 60;
/** Un plat mangé une seule fois n'est pas encore une boîte. */
const MIN_BOX_DAYS = 2;
const MAX_BOXES = 8;
/** Part des boîtes où un aliment doit figurer pour appartenir à la base commune. */
const BASE_SHARE = 0.8;

interface Macros {
  calories: number | null;
  proteins: number | null;
  carbs: number | null;
  fats: number | null;
}

/** Un aliment prêt à noter. */
export interface FridgeFood {
  name: string;
  /** Nom court : deux libellés du même aliment (« Oeuf », « Œuf entier ») n'en font qu'un. */
  label: string;
  family: FoodFamily;
  /** `null` : noté sans poids (favori, saisie libre) ; ses valeurs sont celles de la portion. */
  grams: number | null;
  /** Pour 100 g avec un poids, pour la portion sans. */
  base: Macros;
  source: "library" | "favorite" | "manual" | "habit" | "ai_photo" | "ai_voice" | "barcode";
  /** Identifiant du catalogue, pour l'analyse des micronutriments. */
  foodId: string | null;
}

export type ShelfId = "proteines" | "frais" | "legumes" | "placard" | "boissons" | "fruits";

export interface Shelf {
  id: ShelfId;
  foods: FridgeFood[];
}

export interface FridgeBox {
  id: string;
  /** Ce qui la distingue de ses voisines : « Carottes, œufs ». */
  name: string;
  foods: FridgeFood[];
  calories: number;
  proteins: number;
  /** Le repas enregistré derrière la boîte : lui seul se modifie et se supprime. */
  savedId: string | null;
}

export interface Fridge {
  /** Les aliments communs à toutes les boîtes du haut ; vide s'il n'y en a pas. */
  base: string[];
  boxes: FridgeBox[];
  otherBoxes: FridgeBox[];
  shelves: Shelf[];
  /** La boîte qui comble le mieux les protéines manquantes sans dépasser les calories. */
  bestBoxId: string | null;
}

/** Une ligne du journal ou d'un repas enregistré, réduite à ce qui se remet au journal. */
/** Une ligne du journal ou d'un repas enregistré ; sans poids, elle n'a que ses valeurs. */
type LoggedRow = Macros &
  Pick<NutritionHistoryRow, "name"> &
  Partial<Omit<NutritionHistoryRow, "name" | "date" | "meal" | "created_at" | keyof Macros>> & {
    food_id?: string | null;
  };

export interface SavedDish {
  id: string;
  name: string;
  items: readonly LoggedRow[];
}

const SHELF_OF: Partial<Record<FoodFamily, ShelfId>> = {};
const put = (id: ShelfId, families: FoodFamily[]) => {
  for (const family of families) SHELF_OF[family] = id;
};
put("proteines", [
  "poulet",
  "viande",
  "saucisse",
  "foie-gras",
  "poisson",
  "saumon",
  "crustace",
  "coquillage",
  "oeuf",
  "tofu",
]);
put("frais", [
  "fromage",
  "fromage-blanc",
  "yaourt",
  "lait",
  "beurre",
  "dessert",
  "mayonnaise",
  "pizza",
  "sandwich",
  "soupe",
  "plat",
]);
put("legumes", [
  "algue",
  "aubergine",
  "avocat",
  "betterave",
  "brocoli",
  "carotte",
  "champignon",
  "chou-rouge",
  "courge",
  "courgette",
  "edamame",
  "herbes",
  "legumes",
  "legumineuse",
  "mais",
  "oignon",
  "olive",
  "patate-douce",
  "poivron",
  "salade",
  "tomate",
]);
put("boissons", ["biere", "cafe", "canette", "eau", "jus", "vin"]);
put("fruits", [
  "ananas",
  "baies",
  "banane",
  "cerises",
  "citron",
  "fraise",
  "framboises",
  "kiwi",
  "mangue",
  "melon",
  "orange",
  "peche",
  "poire",
  "pomme",
  "raisin",
]);

/** Tout le reste, y compris ce qu'on ne reconnaît pas, va au placard. */
export const shelfOf = (family: FoodFamily): ShelfId => SHELF_OF[family] ?? "placard";

const SHELF_ORDER: readonly ShelfId[] = [
  "proteines",
  "frais",
  "legumes",
  "placard",
  "boissons",
  "fruits",
];

const macrosOf = (row: Macros): Macros => ({
  calories: row.calories,
  proteins: row.proteins,
  carbs: row.carbs,
  fats: row.fats,
});

/** Les valeurs de l'aliment pour son poids actuel. */
export function foodMacros(food: Pick<FridgeFood, "grams" | "base">): Macros {
  return food.grams == null
    ? food.base
    : macrosOf(calculateNutritionFromGrams(food.grams, food.base));
}

export const foodsTotal = (foods: readonly FridgeFood[]) =>
  foods.map(foodMacros).reduce<{ calories: number; proteins: number }>(
    (sum, m) => ({
      calories: sum.calories + (m.calories ?? 0),
      proteins: sum.proteins + (m.proteins ?? 0),
    }),
    { calories: 0, proteins: 0 },
  );

/** Un aliment du catalogue ou de « Mes aliments » (valeurs pour 100 g), avec un poids. */
export function foodFromSuggestion(
  food: FoodSuggestion,
  grams: number,
  foodId: string | null,
): FridgeFood {
  return {
    name: food.name,
    ...recognizeFood(food.name),
    grams,
    base: macrosOf(food),
    source: "library",
    foodId,
  };
}

/** Une portion aux valeurs fixes : un favori, une création sans poids. */
export function portionFood(
  row: Macros & { name: string },
  source: "favorite" | "manual",
): FridgeFood {
  return {
    name: row.name,
    ...recognizeFood(row.name),
    grams: null,
    base: macrosOf(row),
    source,
    foodId: null,
  };
}

/**
 * La ligne telle qu'elle a été notée. Son poids n'est gardé que s'il redonne bien ses calories : une vieille
 * ligne en portions, ou mangée en partie, reste une portion aux valeurs fixes plutôt que de mentir.
 */
function loggedFood(row: LoggedRow): FridgeFood {
  const name = (row.name ?? "").trim();
  const fixed = macrosOf(row);
  const per100: Macros = {
    calories: row.base_calories ?? null,
    proteins: row.base_proteins ?? null,
    carbs: row.base_carbs ?? null,
    fats: row.base_fats ?? null,
  };
  const grams = resolveConsumedGrams(row);
  const weighed =
    grams != null &&
    grams > 0 &&
    per100.calories != null &&
    Math.abs((per100.calories * grams) / 100 - (row.calories ?? 0)) <=
      Math.max(3, (row.calories ?? 0) * 0.03);
  return {
    name,
    ...recognizeFood(name),
    grams: weighed ? grams : null,
    base: weighed ? per100 : fixed,
    source: "habit",
    foodId: row.food_id ?? null,
  };
}

const addUp = (a: Macros, b: Macros): Macros => {
  const plus = (x: number | null, y: number | null) =>
    x == null && y == null ? null : (x ?? 0) + (y ?? 0);
  return {
    calories: plus(a.calories, b.calories),
    proteins: plus(a.proteins, b.proteins),
    carbs: plus(a.carbs, b.carbs),
    fats: plus(a.fats, b.fats),
  };
};

/** Le même aliment noté deux fois dans un plat n'en fait qu'un : ses poids s'ajoutent. */
function mergeSame(foods: readonly FridgeFood[]): FridgeFood[] {
  return [...groupBy(foods, (food) => foodKey(food.name)).values()].map((same) =>
    same.reduce((a, b) =>
      a.grams != null && b.grams != null && a.base.calories === b.base.calories
        ? { ...a, grams: a.grams + b.grams }
        : { ...a, grams: null, base: addUp(foodMacros(a), foodMacros(b)) },
    ),
  );
}

/** Déjeuner et dîner partagent leurs plats ; les autres repas ont les leurs. */
const sameTable = (a: string | null, b: MealSlug) =>
  a === b || ((a === "dejeuner" || a === "diner") && (b === "dejeuner" || b === "diner"));

const signatureOf = (foods: readonly FridgeFood[]) =>
  [...new Set(foods.map((food) => food.label))].sort().join("|");

function nameBox(foods: readonly FridgeFood[], base: ReadonlySet<string>): string {
  const labels = [...new Set(foods.map((f) => f.label))].filter((label) => !base.has(label));
  // Le légume avant ce qui s'ajoute : « Carottes, œufs », c'est ce qui change d'une boîte à l'autre.
  const vegetable = (label: string) =>
    foods.some((f) => f.label === label && shelfOf(f.family) === "legumes") ? 0 : 1;
  if (base.size > 0) labels.sort((a, b) => vegetable(a) - vegetable(b));
  const shown = labels.slice(0, 3).join(", ");
  return capitalizeFood(shown || "nature");
}

/** Le nom proposé pour un repas qu'on compose : « Poulet, riz, carottes ». */
export const dishName = (foods: readonly FridgeFood[]) =>
  foods.length > 0 ? nameBox(foods, new Set()) : "";

function makeBox(id: string, foods: FridgeFood[], savedId: string | null): FridgeBox {
  const total = foodsTotal(foods);
  return {
    id,
    name: nameBox(foods, new Set()),
    foods,
    calories: Math.round(total.calories),
    proteins: Math.round(total.proteins),
    savedId,
  };
}

function habitualBoxes(rows: readonly NutritionHistoryRow[], meal: MealSlug) {
  const meals = groupBy(
    rows.filter((row) => sameTable(row.meal, meal)),
    (row) => `${row.date}|${row.meal}`,
  );
  const dishes = [...meals].map(([key, mealRows]) => {
    const foods = mergeSame([...mealRows].sort(byProteins).map(loggedFood));
    return { date: key.split("|")[0], foods, signature: signatureOf(foods) };
  });
  return [...groupBy(dishes, (dish) => dish.signature)]
    .map(([signature, same]) => ({
      signature,
      days: new Set(same.map((dish) => dish.date)).size,
      // Les quantités du plus récent.
      latest: same.reduce((a, b) => (b.date > a.date ? b : a)),
    }))
    .filter((dish) => dish.days >= MIN_BOX_DAYS && dish.signature.includes("|"));
}

/** Les aliments présents dans presque toutes les boîtes : au moins deux, sinon il n'y a pas de base. */
function commonBase(dishes: ReadonlyArray<{ days: number; box: FridgeBox }>): string[] {
  const all = dishes.reduce((sum, dish) => sum + dish.days, 0);
  const counts = new Map<string, number>();
  for (const { days, box } of dishes)
    for (const label of new Set(box.foods.map((food) => food.label)))
      counts.set(label, (counts.get(label) ?? 0) + days);
  const base = [...counts].filter(([, days]) => days >= all * BASE_SHARE).map(([label]) => label);
  const carrying = dishes.filter(({ box }) =>
    base.every((label) => box.foods.some((food) => food.label === label)),
  );
  return base.length >= 2 && carrying.length >= 2 ? base : [];
}

function shelvesOf(
  rows: readonly NutritionHistoryRow[],
  customFoods: readonly FoodSuggestion[],
): Shelf[] {
  const typical = computeTypicalGrams(rows);
  const custom = new Map(customFoods.map((food) => [foodKey(food.name), food]));
  const ranked = [...groupBy(rows, (row) => recognizeFood(row.name).label)].map(([label, same]) => {
    // Un aliment, plusieurs libellés : celui qu'il note le plus, avec un poids de préférence.
    const variants = [...groupBy(same, (row) => foodKey(row.name))].map(([key, list]) => ({
      key,
      count: list.length,
      latest: list.reduce((a, b) =>
        b.date > a.date || (b.date === a.date && b.created_at > a.created_at) ? b : a,
      ),
      weighed: list.find((row) => row.base_calories != null && resolveConsumedGrams(row) != null),
    }));
    variants.sort(
      (a, b) =>
        Number(!!b.weighed) - Number(!!a.weighed) ||
        b.count - a.count ||
        a.key.localeCompare(b.key),
    );
    const { key, latest, weighed } = variants[0];
    const grams = typical.get(key);
    // Un aliment corrigé dans « Mes aliments » prime sur ce que dit l'historique.
    const mine = custom.get(key);
    const logged = loggedFood(latest);
    const food: FridgeFood =
      weighed && grams != null
        ? {
            ...logged,
            grams,
            base: mine
              ? macrosOf(mine)
              : {
                  calories: weighed.base_calories,
                  proteins: weighed.base_proteins,
                  carbs: weighed.base_carbs,
                  fats: weighed.base_fats,
                },
            source: "library",
          }
        : { ...logged, source: "library" };
    return { label, days: new Set(same.map((row) => row.date)).size, food };
  });
  ranked.sort((a, b) => b.days - a.days || a.label.localeCompare(b.label, "fr"));
  const byShelf = groupBy(ranked, ({ food }) => shelfOf(food.family));
  return SHELF_ORDER.flatMap((id) => {
    const foods = byShelf.get(id)?.map(({ food }) => food);
    return foods ? [{ id, foods }] : [];
  });
}

export function buildFridge(input: {
  history: readonly NutritionHistoryRow[];
  savedMeals: readonly SavedDish[];
  customFoods: readonly FoodSuggestion[];
  today: string;
  meal: MealSlug;
  /** Ce qu'il reste aujourd'hui ; `null` sans objectif, ou si le repas est déjà noté. */
  missing: { proteins: number; calories: number | null } | null;
}): Fridge {
  const from = addDaysYMD(input.today, -SHELF_DAYS);
  const rows = input.history.filter((row) => row.date >= from && row.name?.trim());

  const saved = input.savedMeals.flatMap((dish) => {
    const foods = mergeSame(
      [...dish.items]
        .filter((row) => row.name?.trim())
        .sort(byProteins)
        .map(loggedFood),
    );
    if (foods.length === 0) return [];
    const box = { ...makeBox(`saved:${dish.id}`, foods, dish.id), name: dish.name };
    return [{ signature: signatureOf(foods), box }];
  });
  const savedBySignature = new Map(saved.map((dish) => [dish.signature, dish.box]));

  const dishes = habitualBoxes(rows, input.meal)
    .map(({ signature, days, latest }) => ({
      signature,
      days,
      box: savedBySignature.get(signature) ?? makeBox(`habit:${signature}`, latest.foods, null),
    }))
    .sort((a, b) => b.days - a.days || a.signature.localeCompare(b.signature))
    .slice(0, MAX_BOXES);

  const base = commonBase(dishes);
  const baseSet = new Set(base);
  const hasBase = (box: FridgeBox) =>
    base.every((label) => box.foods.some((food) => food.label === label));
  const boxes = dishes
    .filter(({ box }) => hasBase(box))
    .map(({ box }) => ({ ...box, name: nameBox(box.foods, baseSet) }));

  const shown = new Set(boxes.map((box) => box.id));
  const otherBoxes = [...dishes.map(({ box }) => box), ...saved.map(({ box }) => box)].filter(
    (box) => !shown.has(box.id) && shown.add(box.id),
  );

  const { missing } = input;
  const best =
    missing && missing.proteins > 0
      ? boxes
          .filter((box) => missing.calories == null || box.calories <= missing.calories)
          .sort(
            (a, b) =>
              Math.min(b.proteins, missing.proteins) - Math.min(a.proteins, missing.proteins) ||
              a.calories - b.calories,
          )[0]
      : undefined;
  // Allumée mais cachée au bout de l'étagère, elle ne servirait à rien : elle passe devant.
  if (best) boxes.sort((a, b) => Number(b.id === best.id) - Number(a.id === best.id));

  return {
    base,
    boxes,
    otherBoxes,
    shelves: shelvesOf(rows, input.customFoods),
    bestBoxId: best?.id ?? null,
  };
}

/** Un poids tapé de travers ne part jamais hors des bornes de la base : elle refuserait la ligne. */
const atMost = (value: number | null, max: number) => (value == null ? null : Math.min(max, value));

/** La ligne à écrire au journal (la date et le repas restent à poser). */
export function fridgeEntry(food: FridgeFood) {
  const { calories, proteins, carbs, fats } = foodMacros(food);
  const weighed = food.grams != null;
  return {
    name: food.name,
    calories: calories == null ? null : atMost(Math.round(calories), MAX_CALORIES),
    proteins: atMost(proteins, MAX_MACRO),
    carbs: atMost(carbs, MAX_MACRO),
    fats: atMost(fats, MAX_MACRO),
    base_calories: weighed ? food.base.calories : null,
    base_proteins: weighed ? food.base.proteins : null,
    base_carbs: weighed ? food.base.carbs : null,
    base_fats: weighed ? food.base.fats : null,
    serving_count: 1,
    percentage_consumed: 100,
    consumed_quantity: food.grams,
    consumed_unit: weighed ? "g" : null,
    consumed_grams_per_unit: null,
    entry_source: food.source as string,
    food_id: food.foodId,
  };
}

/** Le plateau et la journée : l'objectif est-il atteint, manqué, dépassé ? */
export function trayVerdict(
  tray: { calories: number; proteins: number },
  left: { calories: number | null; proteins: number | null },
): { kind: "reached" | "missing" | "over" | "none"; amount: number } {
  if (left.calories != null && tray.calories > Math.max(0, left.calories))
    return { kind: "over", amount: Math.round(tray.calories - Math.max(0, left.calories)) };
  if (left.proteins == null || left.proteins <= 0) return { kind: "none", amount: 0 };
  const missing = Math.round(left.proteins - tray.proteins);
  return missing <= 0 ? { kind: "reached", amount: 0 } : { kind: "missing", amount: missing };
}
