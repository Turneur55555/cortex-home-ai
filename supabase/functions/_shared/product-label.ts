// L'étiquette nutritionnelle d'un emballage, lue sur une photo : des valeurs recopiées, jamais estimées.

/** Ce que l'étiquette dit du produit ; les valeurs sont pour 100 g ou 100 ml. */
export interface ProductLabel {
  /** `null` : le nom n'est pas sur la photo, l'application le demande. */
  name: string | null;
  brand: string | null;
  serving_grams: number | null;
  kcal100: number;
  proteins100: number;
  carbs100: number;
  fats100: number;
}

const per100 = (what: string) => ({ type: "number", description: `${what} pour 100 g ou 100 ml` });

/** Fragment de schéma JSON (tool calling). */
export const LABEL_SCHEMA = {
  type: "object",
  description: "Uniquement si kind vaut « etiquette » : ce qui est imprimé sur l'emballage.",
  properties: {
    name: { type: "string", description: "Nom du produit, seulement s'il se lit sur la photo" },
    brand: { type: "string", description: "Marque, seulement si elle se lit sur la photo" },
    serving_grams: {
      type: "number",
      description: "Poids d'une portion en grammes, s'il est imprimé",
    },
    kcal100: per100("Énergie en kcal, jamais en kJ,"),
    proteins100: per100("Protéines en g"),
    carbs100: per100("Glucides en g"),
    fats100: per100("Matières grasses en g"),
  },
  required: ["kcal100", "proteins100", "carbs100", "fats100"],
  additionalProperties: false,
} as const;

const between = (v: unknown, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max
    ? Math.round(v * 10) / 10
    : null;

const text = (v: unknown): string | null =>
  typeof v === "string" && v.trim().length >= 2 ? v.trim().slice(0, 120) : null;

/**
 * L'étiquette nettoyée ; `null` si elle ne tient pas debout. 1 kcal vaut 4,18 kJ : une énergie bien
 * au-dessus de ce que donnent les macros est la colonne des kJ, lue à la place des kcal.
 */
export function sanitizeLabel(raw: unknown): ProductLabel | null {
  const it = (raw ?? {}) as Record<string, unknown>;
  const energy = between(it.kcal100, 3800);
  const proteins100 = between(it.proteins100, 100);
  const carbs100 = between(it.carbs100, 100);
  const fats100 = between(it.fats100, 100);
  if (energy == null || proteins100 == null || carbs100 == null || fats100 == null) return null;
  if (proteins100 + carbs100 + fats100 > 105) return null;

  const fromMacros = proteins100 * 4 + carbs100 * 4 + fats100 * 9;
  const isKilojoules = fromMacros > 20 && energy > fromMacros * 3;
  const kcal100 = isKilojoules ? Math.round((energy / 4.184) * 10) / 10 : energy;
  if (kcal100 > 900) return null;

  const serving = between(it.serving_grams, 2000);
  return {
    name: text(it.name),
    brand: text(it.brand),
    serving_grams: serving != null && serving > 0 ? serving : null,
    kcal100,
    proteins100,
    carbs100,
    fats100,
  };
}

/** Le même produit en aliment du repas : une portion si elle est imprimée, sinon 100 g. */
export function labelAsItem(label: ProductLabel) {
  const grams = label.serving_grams ?? 100;
  const share = (v: number) => Math.round(((v * grams) / 100) * 10) / 10;
  return {
    name: label.name ?? "Produit",
    grams,
    calories: share(label.kcal100),
    proteins: share(label.proteins100),
    carbs: share(label.carbs100),
    fats: share(label.fats100),
  };
}
