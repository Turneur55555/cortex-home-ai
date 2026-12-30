// Étape "Nutrition Engine" du pipeline : reçoit le JSON brut du Recipe Parser
// et le contexte de qualité des signaux (transcript/légende/image
// disponibles ou non) et produit le contrat final `RecipeExtraction` — bornes
// numériques, valeurs par défaut, et score de confiance final. Aucun appel
// réseau ici : logique pure, testable indépendamment du provider/parser.
import {
  INGREDIENT_CATEGORIES,
  RECIPE_TAGS,
  safeConfidence,
  safeNum,
  type RecipeExtraction,
  type RecipeIngredientExtraction,
  type RecipeMacrosExtraction,
} from "./recipe-import.ts";

interface SignalQuality {
  hasTranscript: boolean;
  hasCaption: boolean;
  hasImage: boolean;
}

/** Contenu propre au provider, non issu de l'IA — recopié tel quel dans la fiche finale. */
interface PassthroughContent {
  originalCaption: string | null;
  authorHandle: string | null;
}

/** Pénalité de confiance cumulée selon les signaux manquants. */
function confidencePenalty(signals: SignalQuality): number {
  let penalty = 0;
  if (!signals.hasTranscript) penalty += 0.15;
  if (!signals.hasCaption) penalty += 0.1;
  if (!signals.hasImage) penalty += 0.25;
  return penalty;
}

/** Minutes bornées 0..600, `null` si absent/non détectable (0 ou invalide côté IA). */
function safeMinutes(v: unknown): number | null {
  const n = safeNum(v, 0);
  return n > 0 && n <= 600 ? Math.round(n) : null;
}

const boundedText = (v: unknown, max: number, fallback: string): string =>
  (typeof v === "string" && v.trim().slice(0, max)) || fallback;

/** Ingrédient rendu par l'IA ou envoyé par l'application, borné. Rayon hors liste fermée : `null`. */
export function sanitizeIngredient(raw: unknown, fallbackName: string): RecipeIngredientExtraction {
  const i = (raw ?? {}) as Record<string, unknown>;
  return {
    name: boundedText(i.name, 150, fallbackName),
    quantity: safeNum(i.quantity, 1),
    unit: boundedText(i.unit, 30, "pièce"),
    grams: safeNum(i.grams, 0) || null,
    category: INGREDIENT_CATEGORIES.find((c) => c === i.category) ?? null,
  };
}

const MAX_STEPS = 12;
const MAX_STEP_LENGTH = 240;

/** Les étapes rendues par l'IA, une par ligne ; `null` s'il n'y en a pas. */
function sanitizeSteps(v: unknown): string | null {
  if (!Array.isArray(v)) return null;
  const steps = v
    .map((step) => boundedText(step, MAX_STEP_LENGTH, "").replace(/\s+/g, " "))
    .filter(Boolean)
    .slice(0, MAX_STEPS);
  return steps.length > 0 ? steps.join("\n") : null;
}

/** Ne garde que les tags de la liste fermée, dédupliqués, max 5. */
function sanitizeTags(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const allowed = new Set<string>(RECIPE_TAGS);
  const seen = new Set<string>();
  for (const t of v) {
    if (typeof t !== "string") continue;
    if (allowed.has(t) && !seen.has(t)) seen.add(t);
    if (seen.size >= 5) break;
  }
  return [...seen];
}

/** Nettoie la sortie brute de l'IA vers le contrat `RecipeExtraction` (bornes + typage). */
export function computeRecipeExtraction(
  raw: Record<string, unknown>,
  fallbackImageUrl: string | null,
  signals: SignalQuality,
  passthrough: PassthroughContent,
): RecipeExtraction {
  const rawIngredients = Array.isArray(raw.ingredients) ? raw.ingredients : [];
  const ingredients = rawIngredients.slice(0, 40).map((i) => sanitizeIngredient(i, "Ingrédient"));

  const ps = (raw.per_serving ?? {}) as Record<string, unknown>;
  const perServing: RecipeMacrosExtraction = {
    calories: safeNum(ps.calories),
    proteins: safeNum(ps.proteins),
    carbs: safeNum(ps.carbs),
    fats: safeNum(ps.fats),
    fiber: safeNum(ps.fiber),
  };

  const servings = Math.max(1, Math.round(safeNum(raw.servings, 1)) || 1);
  const penalty = confidencePenalty(signals);
  const confidence = safeConfidence(
    safeConfidence(raw.confidence, 0.6) * Math.max(0, Math.min(1, 1 - penalty)),
  );

  const { originalCaption, authorHandle } = passthrough;

  return {
    title:
      typeof raw.title === "string" && raw.title.trim()
        ? raw.title.trim().slice(0, 120)
        : "Recette importée",
    imageUrl: fallbackImageUrl,
    servings,
    confidence,
    perServing,
    ingredients:
      ingredients.length > 0
        ? ingredients
        : [{ name: "Ingrédient", quantity: 1, unit: "pièce", grams: null, category: null }],
    notes: typeof raw.notes === "string" ? raw.notes.trim().slice(0, 400) : "",
    originalCaption:
      originalCaption && originalCaption.trim() ? originalCaption.trim().slice(0, 2200) : null,
    aiSummary:
      typeof raw.ai_summary === "string" && raw.ai_summary.trim()
        ? raw.ai_summary.trim().slice(0, 1200)
        : null,
    instructions: sanitizeSteps(raw.steps),
    authorHandle: authorHandle && authorHandle.trim() ? authorHandle.trim().slice(0, 60) : null,
    prepMinutes: safeMinutes(raw.prep_minutes),
    cookMinutes: safeMinutes(raw.cook_minutes),
    tags: sanitizeTags(raw.tags),
  };
}
