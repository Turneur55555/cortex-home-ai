/**
 * « TON CARNET », LES RECETTES PAGE PAR PAGE : LA RÈGLE, EN PUR.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro couleur). Choix de Nathan sur trois maquettes, 30/12/2026.
 *
 * Les photos venaient d'Instagram, dont les adresses meurent en quelques jours : un plat se dessine donc avec
 * ses ingrédients, du plus lourd au plus léger.
 */

import { addDaysYMD } from "@/lib/dates";
import { recognizeFood, type FoodFamily } from "./foodFamilies";
import { MAX_CALORIES, MAX_MACRO } from "./meals";
import { scaleServings, type MacroTotals } from "./recipes";

/** Ce que le carnet lit d'une recette (`Recipe` s'y range tel quel). */
export interface NotebookRecipe {
  id: string;
  name: string;
  tags: readonly string[] | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
}
export interface NotebookIngredient {
  name: string;
  quantity: number | null;
  unit: string | null;
  grams: number | null;
}

// ── Les onglets ─────────────────────────────────────────────────────────

/** Prêt en un quart d'heure, cuisson comprise. */
const QUICK_MINUTES = 15;

export const SECTIONS = [
  { id: "plats", title: "Plats" },
  { id: "rapide", title: "Rapide" },
  { id: "dessert", title: "Dessert" },
  { id: "sauces", title: "Sauces" },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"];

function sectionOf({ name, tags, prep_minutes, cook_minutes }: NotebookRecipe): SectionId {
  if (tags?.includes("Dessert")) return "dessert";
  if (/^(sauce|vinaigrette|dressing)\b/i.test(name.trim())) return "sauces";
  // Sans temps de préparation connu, on ne promet pas que c'est rapide.
  const quick = prep_minutes !== null && prep_minutes + (cook_minutes ?? 0) <= QUICK_MINUTES;
  return quick ? "rapide" : "plats";
}

export interface NotebookPage<R extends NotebookRecipe = NotebookRecipe> {
  recipe: R;
  section: SectionId;
}

/** Les pages, onglet par onglet, puis par ordre alphabétique : une recette garde sa place. */
export function notebookPages<R extends NotebookRecipe>(recipes: readonly R[]): NotebookPage<R>[] {
  const pages = recipes.map((recipe) => ({ recipe, section: sectionOf(recipe) }));
  return SECTIONS.flatMap(({ id }) =>
    pages
      .filter(({ section }) => section === id)
      .sort((a, b) => a.recipe.name.localeCompare(b.recipe.name, "fr", { sensitivity: "base" })),
  );
}

// ── Ce qui s'écrit sur la page ──────────────────────────────────────────

/** « LOADED SWEET POTATO » → « Loaded sweet potato » : un titre crié ne tient pas sur la page. */
export function recipeTitle(name: string): string {
  const title = name.trim();
  if (title.length < 5 || title !== title.toLocaleUpperCase("fr-FR")) return title;
  return title.charAt(0) + title.slice(1).toLocaleLowerCase("fr-FR");
}

/** « 43 min, en tout ». Un seul des deux temps connu, on dit lequel. */
export function recipeTime({
  prep_minutes: prep,
  cook_minutes: cook,
}: Pick<NotebookRecipe, "prep_minutes" | "cook_minutes">): {
  minutes: number;
  what: string;
} | null {
  if (prep && cook) return { minutes: prep + cook, what: "en tout" };
  if (prep) return { minutes: prep, what: "à préparer" };
  return cook ? { minutes: cook, what: "de cuisson" } : null;
}

/** Ils se devinent dans le plat ; dessinés, ils prendraient la place de ce qu'on mange. */
const UNSEEN = new Set<FoodFamily>(["autre", "eau", "epice", "farine", "herbes", "huile"]);
const MAX_DRAWN = 5;

/** Les aliments à dessiner, le plus lourd d'abord : c'est lui qui prend le milieu de la page. */
export function drawnFoods(ingredients: readonly NotebookIngredient[]): FoodFamily[] {
  const weights = new Map<FoodFamily, number>();
  for (const { name, grams } of ingredients) {
    const { family } = recognizeFood(name);
    if (!UNSEEN.has(family)) weights.set(family, (weights.get(family) ?? 0) + (grams ?? 0));
  }
  const drawn = [...weights].sort((a, b) => b[1] - a[1]).map(([family]) => family);
  return drawn.length > 0 ? drawn.slice(0, MAX_DRAWN) : ["plat"];
}

const tenth = (value: number) => Math.round(value * 10) / 10;
const FRACTIONS: readonly [number, string][] = [
  [0.25, "¼"],
  [0.33, "⅓"],
  [0.5, "½"],
  [0.67, "⅔"],
  [0.75, "¾"],
];
const decimal = (value: number) =>
  value.toLocaleString("fr-FR", { maximumFractionDigits: 1, useGrouping: false });

/** « ½ », « 1 ½ », « 3 ». */
function kitchenNumber(value: number): string {
  const whole = Math.floor(value);
  const rest = value - whole;
  const fraction = FRACTIONS.find(([size]) => Math.abs(rest - size) <= 0.04)?.[1];
  if (!fraction) return decimal(value);
  return whole > 0 ? `${whole} ${fraction}` : fraction;
}

const MEASURES = new Set(["g", "kg", "ml", "cl", "l"]);
/** Les cuillères des recettes allemandes et anglaises. */
const SPOONS: Readonly<Record<string, string>> = {
  el: "c. à soupe",
  tbsp: "c. à soupe",
  tl: "c. à café",
  tsp: "c. à café",
};

/** « TL » → « c. à café ». */
export const unitLabel = (unit: string | null): string => {
  const written = unit?.trim() ?? "";
  return SPOONS[written.toLowerCase()] ?? written;
};

/** « 250 g », « ⅓ pièce, 45 g », « à ton goût ». */
export function ingredientAmount({ quantity, unit, grams }: NotebookIngredient): string {
  const measure = unitLabel(unit);
  if (!quantity) {
    if (grams) return `${decimal(grams)}\u00a0g`;
    return !measure || MEASURES.has(measure.toLowerCase()) ? "à ton goût" : measure;
  }
  if (MEASURES.has(measure.toLowerCase())) return `${decimal(quantity)}\u00a0${measure}`;
  const plural = quantity >= 2 && /^(pièce|tranche|gousse|feuille|boîte)$/.test(measure) ? "s" : "";
  const count = [kitchenNumber(quantity), `${measure}${plural}`].filter(Boolean).join(" ");
  return grams ? `${count}, ${decimal(grams)}\u00a0g` : count;
}

/** « Viande de bœuf hachée maigre (10% MG) » → « Viande de bœuf hachée maigre ». */
export function ingredientName(name: string): string {
  const short = name.replace(/\s*\([^)]*\)/g, "").trim() || name.trim();
  return short.charAt(0).toLocaleUpperCase("fr-FR") + short.slice(1);
}

/** Les étapes d'une recette : une par ligne, ou une par phrase quand tout est d'un bloc. */
export function recipeSteps(instructions: string | null | undefined): string[] {
  const text = instructions?.trim();
  if (!text) return [];
  const written = text.includes("\n") ? text : text.replace(/([.!?])\s+(?=\p{Lu})/gu, "$1\n");
  return written
    .split(/\n+/)
    .map((step) => step.replace(/^\s*(\d+[.)]|[-•*])\s*/, "").trim())
    .filter(Boolean);
}

interface Dish {
  servings: number;
  ingredients: readonly { grams: number | null }[];
}
const partWeight = ({ servings, ingredients }: Dish) =>
  ingredients.reduce((sum, { grams }) => sum + (grams ?? 0), 0) / servings;

/** Les valeurs d'une part suivent son poids : changer un ingrédient, ou le nombre de parts, les recalcule. */
export function rescaleMacros<M extends Readonly<Record<string, number>>>(
  macros: M,
  before: Dish,
  after: Dish,
): M {
  const ratio = partWeight(after) / partWeight(before);
  if (!Number.isFinite(ratio) || ratio <= 0) return macros;
  return Object.fromEntries(
    Object.entries(macros).map(([key, value]) => [key, tenth(value * ratio)]),
  ) as M;
}

// ── Le journal ──────────────────────────────────────────────────────────

/** Mangé depuis moins longtemps, il y a des chances qu'il en reste. */
const RECENT_DAYS = 14;

/** Les noms courts de ce qui a été mangé ces deux dernières semaines. */
export function recentFoods(
  history: readonly { name: string | null; date: string }[],
  today: string,
): ReadonlySet<string> {
  const from = addDaysYMD(today, -RECENT_DAYS);
  return new Set(
    history.filter(({ date }) => date > from).map(({ name }) => recognizeFood(name).label),
  );
}

/** La ligne du journal pour `parts` parts mangées (la date et le repas restent à poser). */
export function recipeEntry(
  { id, name, perServingMacros }: { id: string; name: string; perServingMacros: MacroTotals },
  parts: number,
) {
  const eaten = scaleServings(perServingMacros, parts);
  return {
    entry_source: "recipe" as const,
    recipe_id: id,
    name,
    calories: Math.min(MAX_CALORIES, Math.round(eaten.calories)),
    proteins: Math.min(MAX_MACRO, eaten.protein),
    carbs: Math.min(MAX_MACRO, eaten.carbs),
    fats: Math.min(MAX_MACRO, eaten.fat),
    base_calories: Math.round(perServingMacros.calories),
    base_proteins: tenth(perServingMacros.protein),
    base_carbs: tenth(perServingMacros.carbs),
    base_fats: tenth(perServingMacros.fat),
    serving_count: parts,
    percentage_consumed: 100,
  };
}
