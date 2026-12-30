// Analyse d'un repas par l'IA (photo ou texte dicté) : outil imposé au modèle, lecture de sa réponse,
// rattachement des aliments à la table CIQUAL.
import type { SupabaseClient } from "@supabase/supabase-js";
import { toolArguments, type AiTool } from "./ai.ts";
import { matchCatalog, normalizeFoodName } from "./catalog-grounding.ts";
import type { KnownFoodInput } from "./known-foods.ts";
import { MEAL_ITEM_SCHEMA, extractJsonObject, safeNum, sanitizeMealItem } from "./meal-items.ts";
import { MEAL_SLUGS, isMealSlug } from "./meals.ts";

/** Outil `save_meal` : la liste des aliments du repas, avec masse et macros. */
export function mealTool(
  descriptions: { tool: string; meal: string; items: string },
  extraProperties: Record<string, unknown> = {},
  { itemSchema = MEAL_ITEM_SCHEMA as object, minItems = 1, required = ["items"] } = {},
): AiTool {
  return {
    type: "function",
    function: {
      name: "save_meal",
      description: descriptions.tool,
      parameters: {
        type: "object",
        properties: {
          meal: { type: "string", enum: [...MEAL_SLUGS], description: descriptions.meal },
          confidence: { type: "number", description: "Niveau de confiance global 0..1" },
          ...extraProperties,
          items: {
            type: "array",
            description: descriptions.items,
            items: itemSchema,
            minItems,
          },
        },
        required,
        additionalProperties: false,
      },
    },
  };
}

/** Réponse du modèle — appel d'outil, sinon JSON glissé dans le texte. `null` sans aucun aliment. */
export function readMealAnswer(
  message: Parameters<typeof toolArguments>[0],
): (Record<string, unknown> & { items: unknown[] }) | null {
  const answer = (toolArguments(message) ?? extractJsonObject(message.content ?? "")) as Record<
    string,
    unknown
  > | null;
  if (Array.isArray(answer?.items) && answer.items.length > 0) {
    return { ...answer, items: answer.items };
  }
  // Un seul aliment rendu à plat, sans liste.
  return typeof answer?.calories === "number" ? { ...answer, items: [answer] } : null;
}

/** Résultat envoyé à l'application : aliments nettoyés, avec les valeurs CIQUAL quand elles existent. */
export async function mealResult(
  supa: SupabaseClient,
  answer: Record<string, unknown> & { items: unknown[] },
  knownFoods: KnownFoodInput[],
  defaultConfidence: number,
) {
  const items = answer.items.map(sanitizeMealItem);
  // Les aliments déjà connus du journal gardent leurs propres valeurs : pas de recherche pour eux.
  const known = new Set(knownFoods.map((f) => normalizeFoodName(f.name)));
  const catalog = await matchCatalog(supa, Deno.env.get("GEMINI_API_KEY") ?? "", items, (name) =>
    known.has(normalizeFoodName(name)),
  );
  return {
    items: items.map((item, i) => (catalog[i] ? { ...item, catalog: catalog[i] } : item)),
    // Pas de repas inventé : sans indication du modèle, l'application choisit (créneau, puis heure).
    meal: isMealSlug(answer.meal as string) ? answer.meal : undefined,
    confidence: safeNum(answer.confidence, defaultConfidence),
  };
}
