/**
 * Import de recettes — contrats de domaine (zéro React, zéro couleur).
 *
 * L'objectif de cette abstraction est qu'une seule UI et un seul pipeline
 * servent toutes les sources : Instagram (V1), puis TikTok, YouTube Shorts,
 * vidéo locale, photo, ou URL de site de recettes. Ajouter une source =
 * ajouter un `RecipeImporter` dans le registre, rien d'autre.
 */

export type RecipeSourceKind =
  | "instagram"
  | "tiktok"
  | "youtube-shorts"
  | "local-video"
  | "photo"
  | "recipe-url";

/** Tags produit — liste fermée, miroir de RECIPE_TAGS (supabase/functions/_shared/recipe-import.ts). */
export const RECIPE_TAGS = [
  "High Protein",
  "Healthy",
  "Meal Prep",
  "Low Carb",
  "Vegetarian",
  "Vegan",
  "Dessert",
  "Breakfast",
  "Lunch",
  "Dinner",
  "Snack",
  "Spicy",
  "Quick Recipe",
] as const;

/** Ce que l'app en montre : la liste reste en anglais dans la base et pour l'IA. */
export const TAG_LABELS: Readonly<Record<(typeof RECIPE_TAGS)[number], string>> = {
  "High Protein": "Riche en protéines",
  Healthy: "Équilibré",
  "Meal Prep": "À préparer d'avance",
  "Low Carb": "Peu de glucides",
  Vegetarian: "Végétarien",
  Vegan: "Végan",
  Dessert: "Dessert",
  Breakfast: "Petit-déjeuner",
  Lunch: "Déjeuner",
  Dinner: "Dîner",
  Snack: "Collation",
  Spicy: "Épicé",
  "Quick Recipe": "Vite fait",
};

/** Étape affichée pendant l'analyse. Les durées servent à la simulation V1. */
export interface ImportStage {
  key: string;
  label: string;
  /** Durée simulée en ms (ignorée quand le pipeline sera réel). */
  durationMs: number;
}

/** Rayons de courses — miroir de INGREDIENT_CATEGORIES (supabase/functions/_shared/recipe-import.ts). */
export type IngredientCategory =
  | "Fruits et légumes"
  | "Viandes"
  | "Poissons"
  | "Produits laitiers"
  | "Épicerie"
  | "Surgelés"
  | "Boissons"
  | "Divers";

interface ImportedIngredient {
  name: string;
  /** Quantité affichée (ex. 2). */
  quantity: number;
  /** Unité affichée (ex. "c. à soupe", "g", "pièce"). */
  unit: string;
  /** Masse normalisée en grammes quand elle est estimable. */
  grams: number | null;
  /** Rayon de courses — best-effort IA, `null` si non déterminable. */
  category: IngredientCategory | null;
}

export interface ImportedMacros {
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
  fiber: number;
}

export interface ImportedRecipe {
  title: string;
  imageUrl: string | null;
  servings: number;
  /** Niveau de confiance global de l'analyse, entre 0 et 1. */
  confidence: number;
  /** Macros pour UNE portion. */
  perServing: ImportedMacros;
  ingredients: ImportedIngredient[];
  sourceKind: RecipeSourceKind;
  sourceUrl: string | null;
  /** Note libre issue de l'analyse (approximations, hypothèses). */
  notes?: string;
  /**
   * Id de la recette persistée côté serveur (`recipes`), quand le pipeline
   * l'a créée — `null` pour les sources encore simulées côté client. Permet
   * de réutiliser la recette déjà créée lors de l'ajout au journal, sans la
   * dupliquer.
   */
  recipeId: string | null;
  /** Légende/description ORIGINALE du post source — distincte de `notes` (hypothèses de l'IA). */
  originalCaption: string | null;
  /** Résumé structuré généré par l'IA (principe, ingrédients clés, cuisson, points importants) — ne remplace jamais `originalCaption`. */
  aiSummary: string | null;
  /** Les étapes, une par ligne — `null` quand le post ne dit pas comment faire. */
  instructions: string | null;
  /** @handle Instagram de l'auteur — best-effort, `null` si non détectable. */
  authorHandle: string | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  /** Sous-ensemble de RECIPE_TAGS, généré par l'IA — reste modifiable côté utilisateur. */
  tags: string[];
}

export type ImportInput = { kind: "url"; value: string } | { kind: "file"; value: File };

export interface RecipeImporter {
  kind: RecipeSourceKind;
  /** Libellé produit (UI). */
  label: string;
  /** Une source non disponible est affichée comme « bientôt ». */
  available: boolean;
  /** Décide si cet importeur sait traiter l'entrée fournie. */
  canHandle(input: ImportInput): boolean;
  /** Exécute le pipeline. `onStage` est appelé au début de chaque étape. */
  run(input: ImportInput, onStage: (stageKey: string) => void): Promise<ImportedRecipe>;
}

/** Confiance -> libellé produit. */
export function confidenceLabel(confidence: number): "Faible" | "Moyenne" | "Élevée" {
  if (confidence >= 0.8) return "Élevée";
  if (confidence >= 0.55) return "Moyenne";
  return "Faible";
}

/** Macros totales de la recette (portions × macros par portion). */
export function totalMacros(recipe: ImportedRecipe): ImportedMacros {
  const s = recipe.servings > 0 ? recipe.servings : 1;
  const r = (v: number) => Math.round(v * 10) / 10;
  return {
    calories: Math.round(recipe.perServing.calories * s),
    proteins: r(recipe.perServing.proteins * s),
    carbs: r(recipe.perServing.carbs * s),
    fats: r(recipe.perServing.fats * s),
    fiber: r(recipe.perServing.fiber * s),
  };
}
