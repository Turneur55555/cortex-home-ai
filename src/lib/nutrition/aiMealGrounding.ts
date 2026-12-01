// Analyse IA d'un repas (photo, voix) : ancrage sur les aliments du joueur et
// révision des aliments proposés — zéro React, zéro réseau.
//
// Mesure de production (01/12/2026) : du 1er au 8 novembre, 6 dîners sur 8
// ont été saisis par l'IA (photo ou voix, le soir ou le lendemain matin) — c'est
// le chemin du repas le plus difficile à saisir. Mais l'IA réinventait à chaque
// fois le nom et la valeur /100 g d'aliments que le journal connaît déjà :
// « Harissa » à 35 kcal/100 g un soir, « Harissa (sauce au piment),
// préemballée » à 76 le lendemain ; « Œuf entier » / « Œufs » / « Oeuf » ;
// « Poulet » / « Poulet (blanc cuit) ». Conséquences : des valeurs qui
// divergent d'un soir à l'autre pour le même aliment, et des repas habituels
// qui ne se reconnaissent plus (`habits.ts` compte par nom).
//
// Deux remèdes, dans cet ordre :
//   1. le client envoie à l'IA les aliments DÉJÀ dans son journal (nom exact +
//      valeurs /100 g) : elle réutilise le nom quand elle reconnaît l'aliment ;
//   2. le client RECALCULE ensuite les macros de chaque aliment reconnu à partir
//      de ses propres valeurs /100 g (calcul déterministe, jamais l'estimation
//      du modèle). L'IA ne garde la main que sur ce qu'elle seule peut faire :
//      identifier l'aliment et estimer son poids.
//
// Le rapprochement est volontairement STRICT : un même aliment cru et cuit n'a
// pas la même valeur (riz cru 350 kcal/100 g, cuit 130). « Riz » sur une
// assiette n'est donc jamais rapproché de « Riz blanc, cru ».

import { foodIdentity, foodKey, type NutritionHistoryRow } from "./habits";
import { clampMacroSet, type MacroSet } from "./meals";
import { buildAiMealLogEntry, resolveConsumedGrams } from "./weight";

/** Un aliment du journal, tel qu'on le décrit à l'IA (valeurs pour 100 g). */
export interface KnownFood {
  name: string;
  kcal100: number;
  proteins100: number;
  carbs100: number;
  fats100: number;
  /** Nombre de saisies de cet aliment dans la fenêtre lue. */
  uses: number;
}

/** Un aliment proposé par l'IA (contrat commun scan-meal / parse-meal-text). */
export interface AiMealItem {
  name: string;
  grams: number;
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
  /**
   * Nom de l'aliment du journal dont les valeurs /100 g ont servi au calcul ;
   * absent quand les macros sont l'estimation du modèle.
   */
  groundedOn?: string;
  /** D'où viennent les valeurs : ton journal, ou la table CIQUAL. */
  groundedBy?: "journal" | "catalog";
  /** Aliment du catalogue `foods` (enregistré dans `nutrition.food_id`). */
  foodId?: string;
  /** Correspondance CIQUAL proposée par le serveur (`_shared/catalog-grounding.ts`). */
  catalog?: CatalogMatch;
}

/** Valeurs CIQUAL d'un aliment, choisies par le serveur parmi des candidats de la base. */
export interface CatalogMatch {
  food_id: string;
  name: string;
  kcal100: number;
  proteins100: number;
  carbs100: number;
  fats100: number;
}

export const KNOWN_FOODS_RULES = {
  /** Plafond de la liste envoyée à l'IA (prompt court, ~4 Ko). */
  limit: 60,
  /** Un aliment saisi une seule fois n'est pas encore « un aliment du joueur ». */
  minUses: 2,
} as const;

// ─── Reconnaissance stricte ────────────────────────────────────────────────

/** Nom comparable : minuscules, sans accents ni ponctuation. */
export function comparableName(name: string | null | undefined): string {
  return foodKey(name)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const RAW_WORDS = new Set(["cru", "crus", "crue", "crues", "sec", "secs", "seche", "seches"]);
const COOKED_WORDS = new Set([
  "cuit",
  "cuits",
  "cuite",
  "cuites",
  "bouilli",
  "bouillie",
  "vapeur",
  "grille",
  "grilles",
  "grillee",
  "grillees",
  "frit",
  "frits",
  "frite",
  "frites",
  "poele",
  "poelee",
  "roti",
  "rotie",
  "prepared",
  "cooked",
]);

export type CookingState = "raw" | "cooked" | "unspecified";

/** État de cuisson lu dans le nom (le même aliment cru et cuit n'a pas la même valeur). */
export function cookingState(name: string | null | undefined): CookingState {
  const words = comparableName(name).split(" ");
  if (words.some((w) => RAW_WORDS.has(w))) return "raw";
  if (words.some((w) => COOKED_WORDS.has(w))) return "cooked";
  return "unspecified";
}

/** Clé de regroupement : même identité ET même état de cuisson. */
export function groundingKey(name: string | null | undefined): string {
  const identity = foodIdentity(name);
  return identity ? `${identity}|${cookingState(name)}` : "";
}

// ─── Aliments du joueur ────────────────────────────────────────────────────

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Valeurs /100 g exploitables d'une ligne du journal (`base_*` est /100 g en g ou ml). */
function per100Of(row: NutritionHistoryRow): Omit<KnownFood, "name" | "uses"> | null {
  const unit = row.consumed_unit;
  if (unit != null && unit !== "g" && unit !== "ml") return null;
  const grams = resolveConsumedGrams(row);
  if (grams == null || !(grams > 0)) return null;
  const kcal = row.base_calories;
  if (kcal == null || !Number.isFinite(kcal) || kcal < 0 || kcal > 900) return null;
  const p = row.base_proteins ?? 0;
  const c = row.base_carbs ?? 0;
  const f = row.base_fats ?? 0;
  if (![p, c, f].every((v) => Number.isFinite(v) && v >= 0)) return null;
  // Plus de 105 g de macros pour 100 g : valeur impossible, jamais une référence.
  if (p + c + f > 105) return null;
  return { kcal100: kcal, proteins100: p, carbs100: c, fats100: f };
}

/**
 * Les aliments du journal, du plus saisi au moins saisi : une entrée par
 * aliment (identité + état de cuisson), sous son libellé le plus saisi (à
 * égalité, le plus récent), avec la médiane des valeurs /100 g de CE libellé.
 */
export function buildKnownFoods(
  rows: ReadonlyArray<NutritionHistoryRow>,
  options: { limit?: number; minUses?: number } = {},
): KnownFood[] {
  const limit = options.limit ?? KNOWN_FOODS_RULES.limit;
  const minUses = options.minUses ?? KNOWN_FOODS_RULES.minUses;

  interface LabelAgg {
    name: string;
    latest: string;
    values: Array<Omit<KnownFood, "name" | "uses">>;
  }
  const groups = new Map<string, { uses: number; latest: string; labels: Map<string, LabelAgg> }>();

  for (const row of rows) {
    const per100 = per100Of(row);
    if (!per100) continue;
    const name = (row.name ?? "").trim().replace(/\s+/g, " ");
    const key = groundingKey(name);
    if (!key) continue;
    const stamp = `${row.date}T${row.created_at}`;
    let group = groups.get(key);
    if (!group) {
      group = { uses: 0, latest: "", labels: new Map() };
      groups.set(key, group);
    }
    group.uses += 1;
    if (stamp > group.latest) group.latest = stamp;
    const labelKey = foodKey(name);
    let label = group.labels.get(labelKey);
    if (!label) {
      label = { name, latest: "", values: [] };
      group.labels.set(labelKey, label);
    }
    label.values.push(per100);
    if (stamp > label.latest) {
      label.latest = stamp;
      label.name = name;
    }
  }

  const out: Array<KnownFood & { latest: string }> = [];
  for (const group of groups.values()) {
    if (group.uses < minUses) continue;
    const labels = [...group.labels.values()].sort(
      (a, b) =>
        b.values.length - a.values.length ||
        (a.latest < b.latest ? 1 : a.latest > b.latest ? -1 : 0),
    );
    const best = labels[0];
    out.push({
      name: best.name,
      kcal100: Math.round(median(best.values.map((v) => v.kcal100))),
      proteins100: round1(median(best.values.map((v) => v.proteins100))),
      carbs100: round1(median(best.values.map((v) => v.carbs100))),
      fats100: round1(median(best.values.map((v) => v.fats100))),
      uses: group.uses,
      latest: group.latest,
    });
  }

  return out
    .sort((a, b) => b.uses - a.uses || (a.latest < b.latest ? 1 : a.latest > b.latest ? -1 : 0))
    .slice(0, limit)
    .map(({ latest: _latest, ...food }) => food);
}

/** Forme envoyée aux edge functions (`known_foods`). */
export function knownFoodsPayload(known: ReadonlyArray<KnownFood>): Array<Omit<KnownFood, "uses">> {
  return known.map(({ name, kcal100, proteins100, carbs100, fats100 }) => ({
    name,
    kcal100,
    proteins100,
    carbs100,
    fats100,
  }));
}

/**
 * L'aliment du journal qui correspond à un aliment proposé par l'IA : même nom
 * (aux accents, à la casse et à la ponctuation près), ou même identité avec le
 * même état de cuisson. `null` sinon — jamais de rapprochement approximatif.
 */
export function findKnownFood(name: string, known: ReadonlyArray<KnownFood>): KnownFood | null {
  const wanted = comparableName(name);
  if (!wanted) return null;
  const exact = known.find((k) => comparableName(k.name) === wanted);
  if (exact) return exact;
  const key = groundingKey(name);
  return known.find((k) => groundingKey(k.name) === key) ?? null;
}

/** Macros d'un aliment du journal pour `grams` g (arrondis du journal). */
function macrosFromKnown(food: KnownFood, grams: number): MacroSet {
  const ratio = grams / 100;
  return clampMacroSet({
    calories: Math.round(food.kcal100 * ratio),
    proteins: round1(food.proteins100 * ratio),
    carbs: round1(food.carbs100 * ratio),
    fats: round1(food.fats100 * ratio),
  });
}

/**
 * Remplace, pour chaque aliment reconnu, le nom et les macros estimés par
 * l'IA par ceux du journal (au poids estimé par l'IA). Un aliment sans poids
 * ou non reconnu est laissé tel quel.
 */
export function groundAiItems(
  items: ReadonlyArray<AiMealItem>,
  known: ReadonlyArray<KnownFood>,
): AiMealItem[] {
  return items.map((raw) => {
    const { catalog, ...item } = raw;
    if (!(item.grams > 0)) return { ...item };
    // 1. Ton journal d'abord : tes noms, tes valeurs.
    const food = findKnownFood(item.name, known);
    if (food) {
      return {
        ...item,
        name: food.name,
        ...macrosFromKnown(food, item.grams),
        groundedOn: food.name,
        groundedBy: "journal",
      } as AiMealItem;
    }
    // 2. Sinon la table CIQUAL, quand le serveur y a trouvé le même aliment.
    if (catalog && catalog.kcal100 > 0 && catalog.kcal100 <= 900) {
      const asKnown: KnownFood = { ...catalog, uses: 0 };
      return {
        ...item,
        name: catalog.name,
        ...macrosFromKnown(asKnown, item.grams),
        groundedOn: catalog.name,
        groundedBy: "catalog",
        foodId: catalog.food_id,
      } as AiMealItem;
    }
    return { ...item };
  });
}

// ─── Révision par le joueur ────────────────────────────────────────────────

/**
 * Macros d'un aliment proposé, ramenés à un nouveau poids (même densité). `null`
 * si le poids d'origine ou le nouveau poids est inexploitable.
 */
export function rescaleMacrosForGrams(item: AiMealItem, grams: number | null): MacroSet | null {
  if (grams == null || !(grams > 0) || !(item.grams > 0)) return null;
  const ratio = grams / item.grams;
  return clampMacroSet({
    calories: Math.round(item.calories * ratio),
    proteins: round1(item.proteins * ratio),
    carbs: round1(item.carbs * ratio),
    fats: round1(item.fats * ratio),
  });
}

/** Valeurs saisies dans la ligne d'édition (déjà converties ; `null` = vide ou illisible). */
export interface AiItemDraftValues {
  name: string;
  grams: number | null;
  calories: number | null;
  proteins: number | null;
  carbs: number | null;
  fats: number | null;
}

const sameValue = (a: number | null, b: number) => a != null && Math.abs(a - b) < 0.05;

/**
 * Valide la ligne d'édition. Si le joueur n'a changé QUE le poids, les macros
 * suivent le poids : garder les kcal de l'ancien poids enregistrerait une
 * valeur /100 g fausse (`base_*` est dérivé de kcal ÷ poids à l'insertion).
 * S'il a corrigé les macros lui-même, ses valeurs sont gardées telles quelles.
 */
export function applyAiItemEdit(original: AiMealItem, draft: AiItemDraftValues): AiMealItem {
  const name = draft.name.trim() || "Aliment";
  const grams = draft.grams != null && draft.grams > 0 ? draft.grams : 0;
  const macrosUntouched =
    sameValue(draft.calories, original.calories) &&
    sameValue(draft.proteins, original.proteins) &&
    sameValue(draft.carbs, original.carbs) &&
    sameValue(draft.fats, original.fats);

  const rescaled =
    macrosUntouched && grams !== original.grams ? rescaleMacrosForGrams(original, grams) : null;
  const macros =
    rescaled ??
    clampMacroSet({
      calories: draft.calories ?? 0,
      proteins: draft.proteins ?? 0,
      carbs: draft.carbs ?? 0,
      fats: draft.fats ?? 0,
    });

  // Le calcul reste « du journal » tant que le nom et la densité n'ont pas bougé.
  const stillGrounded =
    original.groundedOn != null &&
    foodKey(name) === foodKey(original.name) &&
    (macrosUntouched || rescaled != null);

  const next: AiMealItem = { name, grams, ...macros } as AiMealItem;
  if (stillGrounded) {
    next.groundedOn = original.groundedOn;
    if (original.groundedBy) next.groundedBy = original.groundedBy;
    if (original.foodId) next.foodId = original.foodId;
  }
  return next;
}

/**
 * Repas pré-sélectionné après une analyse : celui d'où le joueur est parti
 * (créneau ouvert), sinon le repas déduit par l'IA quand elle a une vraie
 * information (le texte dicté, « ce midi… »), sinon l'heure.
 */
export function resolveAnalyzedMeal<T extends string>(input: {
  fromSlot: T | null | undefined;
  aiGuess: T | null | undefined;
  byHour: T;
  trustAiGuess: boolean;
}): T {
  if (input.fromSlot) return input.fromSlot;
  if (input.trustAiGuess && input.aiGuess) return input.aiGuess;
  return input.byHour;
}

/**
 * Nom proposé pour enregistrer un repas analysé dans « Mes repas » : ses deux
 * aliments les plus caloriques (« Ramen végétarien + Œufs »), sans ce qui est
 * entre parenthèses ni après la virgule, 60 caractères au plus.
 */
export function defaultSavedMealName(items: ReadonlyArray<AiMealItem>): string {
  const short = (n: string) =>
    n
      .replace(/\([^)]*\)/g, " ")
      .split(",")[0]
      .replace(/\s+/g, " ")
      .trim();
  const names = [...items]
    .sort((a, b) => b.calories - a.calories)
    .map((i) => short(i.name))
    .filter(Boolean)
    .filter((n, idx, all) => all.indexOf(n) === idx)
    .slice(0, 2);
  const joined = names.join(" + ") || "Mon repas";
  return joined.length > 60 ? `${joined.slice(0, 59).trimEnd()}…` : joined;
}

/** Ligne de repas enregistré (`create_saved_meal`), au contrat du journal. */
export interface SavedMealItemDraft {
  food_id: null;
  name: string;
  calories: number | null;
  proteins: number | null;
  carbs: number | null;
  fats: number | null;
  base_calories: number | null;
  base_proteins: number | null;
  base_carbs: number | null;
  base_fats: number | null;
  serving_count: number;
  consumed_quantity: number | null;
  consumed_unit: string | null;
  consumed_grams_per_unit: null;
}

/** Lignes de repas enregistré, au même contrat que le journal (poids de référence + /100 g). */
export function savedMealItemsFromAi(items: ReadonlyArray<AiMealItem>): SavedMealItemDraft[] {
  return items.map((item) => {
    const e = buildAiMealLogEntry({ ...item, ...clampMacroSet(item) });
    return {
      food_id: null,
      name: e.name,
      calories: e.calories,
      proteins: e.proteins,
      carbs: e.carbs,
      fats: e.fats,
      base_calories: e.base_calories,
      base_proteins: e.base_proteins,
      base_carbs: e.base_carbs,
      base_fats: e.base_fats,
      serving_count: 1,
      consumed_quantity: e.consumed_quantity,
      consumed_unit: e.consumed_unit,
      consumed_grams_per_unit: null,
    };
  });
}
