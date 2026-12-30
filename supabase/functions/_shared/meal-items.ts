// Contrat commun aux edge functions d'analyse de repas (scan-meal, parse-meal-text).
//
// Chaque aliment détecté par l'IA doit TOUJOURS porter son poids estimé
// (grams), en plus des macros — jamais uniquement les macros seules. C'est
// ce poids qui devient le poids de référence du journal côté client
// (consumed_quantity / consumed_unit = "g"), tant que l'utilisateur ne le
// modifie pas. Avant l'introduction de ce contrat, le poids était bien
// estimé en interne par le modèle (étape de raisonnement) mais jamais
// exposé dans le schéma de sortie — donc systématiquement perdu.

interface MealItem {
  name: string;
  grams: number;
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
  /** Centre de l'aliment sur la photo, en millièmes de sa largeur et de sa hauteur. */
  x?: number;
  y?: number;
}

/** Fragment de schéma JSON (tool calling) commun à un aliment détecté. */
export const MEAL_ITEM_SCHEMA = {
  type: "object",
  properties: {
    name: {
      type: "string",
      description: "Nom de l'aliment avec quantité si pertinent",
    },
    grams: {
      type: "number",
      description:
        "Masse estimée en grammes pour cet aliment — celle utilisée pour calculer ses macros. Sera enregistrée comme poids de référence.",
    },
    calories: { type: "number", description: "kcal pour cette masse estimée" },
    proteins: { type: "number", description: "Protéines en g" },
    carbs: { type: "number", description: "Glucides en g" },
    fats: { type: "number", description: "Lipides en g" },
  },
  required: ["name", "grams", "calories", "proteins", "carbs", "fats"],
  additionalProperties: false,
} as const;

const SPOT = (side: string, from: string, to: string) => ({
  type: "integer",
  description: `Centre de l'aliment sur la photo, en millièmes de sa ${side} : 0 ${from}, 1000 ${to}. Absent s'il ne se voit pas.`,
});

/** Le même aliment, situé sur la photo. */
export const PHOTO_ITEM_SCHEMA = {
  ...MEAL_ITEM_SCHEMA,
  properties: {
    ...MEAL_ITEM_SCHEMA.properties,
    x: SPOT("largeur", "à gauche", "à droite"),
    y: SPOT("hauteur", "en haut", "en bas"),
  },
} as const;

/** Nombre borné ≥ 0, 1 décimale — sanitize commun des valeurs numériques IA. */
export function safeNum(v: unknown, fallback = 0): number {
  return typeof v === "number" && isFinite(v) && v >= 0 ? Math.round(v * 10) / 10 : fallback;
}

const isSpot = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1000;

/** Nettoie un item brut (issu du parsing IA) vers le contrat MealItem. */
export function sanitizeMealItem(item: unknown): MealItem {
  const it = (item ?? {}) as Record<string, unknown>;
  return {
    name: typeof it.name === "string" ? it.name.slice(0, 200) : "Aliment",
    grams: safeNum(it.grams),
    calories: safeNum(it.calories),
    proteins: safeNum(it.proteins),
    carbs: safeNum(it.carbs),
    fats: safeNum(it.fats),
    // Une moitié de point ne situe rien : les deux, ou aucun.
    ...(isSpot(it.x) && isSpot(it.y) && { x: Math.round(it.x), y: Math.round(it.y) }),
  };
}

/**
 * Premier objet JSON d'un texte libre (réponse hors tool calling) : du premier
 * « { » au dernier « } ». L'ancienne extraction non gourmande (`\{[\s\S]*?\}`)
 * s'arrêtait à la première accolade fermante — celle du premier aliment — et
 * ne lisait donc jamais un résultat `{ items: [...] }`.
 */
export function extractJsonObject(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}
