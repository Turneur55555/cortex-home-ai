// Étape "Recipe Parser" du pipeline : reçoit le contenu extrait par un
// provider (InstagramContent — ou un futur équivalent TikTok/YouTube), fait
// l'appel IA multimodal (tool calling) et retourne le JSON brut du modèle,
// AVANT sanitation. La sanitation/bornage + score de confiance final sont la
// responsabilité de la Nutrition Engine (nutrition-engine.ts) — ce module ne
// fait que parler à l'IA et parser sa réponse.
import { AI_TIMEOUT, askGemini, toolArguments } from "./ai.ts";
import {
  INGREDIENT_SCHEMA,
  perServingSchema,
  RECIPE_TAGS,
  RecipeImportError,
} from "./recipe-import.ts";
import type { InstagramContent } from "./instagram-provider.ts";
import { buildLanguageDirective, detectLanguage } from "./recipe-language.ts";

const RECIPE_TOOL = {
  type: "function",
  function: {
    name: "save_recipe",
    description: "Enregistrer la fiche recette reconstituée à partir du contenu analysé",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Nom du plat" },
        servings: { type: "number", description: "Nombre de portions du plat" },
        confidence: { type: "number", description: "Confiance globale de l'analyse, entre 0 et 1" },
        notes: {
          type: "string",
          description:
            "Hypothèses/approximations faites (quantités estimées, ingrédient incertain, etc.)",
        },
        ai_summary: {
          type: "string",
          description:
            "Résumé clair de la recette en 3-5 phrases : principe du plat, ingrédients principaux, mode de cuisson, points importants (ex. temps de repos, technique clé). Ne répète pas mot pour mot la légende du post.",
        },
        steps: {
          type: "array",
          description:
            "Les étapes de la préparation, dans l'ordre, une action par étape. Vide si le contenu ne dit pas comment faire.",
          items: { type: "string" },
          maxItems: 12,
        },
        prep_minutes: {
          type: "number",
          description:
            "Temps de préparation en minutes, si détectable dans le contenu — 0 si non détectable.",
        },
        cook_minutes: {
          type: "number",
          description:
            "Temps de cuisson en minutes, si détectable dans le contenu — 0 si non détectable.",
        },
        tags: {
          type: "array",
          description:
            "1 à 5 tags parmi la liste fermée fournie, les plus pertinents pour cette recette.",
          items: { type: "string", enum: [...RECIPE_TAGS] },
          maxItems: 5,
        },
        ingredients: {
          type: "array",
          description:
            "Chaque ingrédient identifié séparément, avec sa quantité et sa masse estimée.",
          items: INGREDIENT_SCHEMA,
          minItems: 1,
        },
        per_serving: perServingSchema("Macros pour UNE SEULE portion"),
      },
      required: ["title", "servings", "steps", "ingredients", "per_serving"],
      additionalProperties: false,
    },
  },
};

const RECIPE_SYSTEM_PROMPT = `Tu es un nutritionniste expert qui reconstitue une fiche recette complète à partir du contenu d'un post de réseau social (image/miniature, légende, transcription audio si disponible).

Méthode :
1. Identifie le plat et son nombre de portions probable.
2. Liste CHAQUE ingrédient séparément (jamais un plat entier comme une seule entrée), avec sa quantité dans une unité naturelle (g, cl, pièce, c. à soupe...), sa masse estimée en grammes, et son rayon de courses ("category", liste fermée).
3. Calcule les macros (kcal, protéines, glucides, lipides, fibres) pour UNE SEULE portion, cohérentes avec la somme des ingrédients divisée par le nombre de portions.
4. Si une source d'information manque (pas de transcription audio, légende vague), fais une estimation raisonnable à partir de ce qui est disponible et BAISSE le niveau de confiance en conséquence. N'invente jamais un ingrédient qui ne serait ni visible ni mentionné.
5. Résume dans "notes" les principales hypothèses ou approximations faites (distinct de "ai_summary" ci-dessous).
6. Rédige "ai_summary" : un résumé autonome de la recette (principe du plat, ingrédients principaux, mode de cuisson, points importants) — quelqu'un doit pouvoir cuisiner le plat en le lisant, sans jamais avoir besoin de retourner voir le post original.
7. Écris "steps" : les étapes à suivre, dans l'ordre, à l'impératif et à la deuxième personne du singulier (« Coupe », « Ajoute »), une action par étape, 140 caractères au plus, sans numéro ni emoji. Garde les températures, les durées et les quantités du contenu, et n'en ajoute AUCUNE qui n'y soit pas : une étape sans durée connue s'écrit sans durée. Une viande, un poisson, un crustacé ou un œuf dont la cuisson n'est pas expliquée s'écrit « cuit » (« le poulet cuit »). Si le contenu ne dit pas comment faire, renvoie une liste vide.
8. Estime "prep_minutes"/"cook_minutes" UNIQUEMENT s'ils sont raisonnablement déductibles (légende, transcription, étapes visibles) — 0 sinon, ne devine jamais un chiffre arbitraire.
9. Choisis "tags" parmi la liste fermée fournie par le schéma — uniquement ceux clairement justifiés par la recette (macros, ingrédients, contexte du repas).

Retourne STRICTEMENT du JSON via tool calling. Tout le texte en FRANÇAIS.`;

/** Appelle Gemini 2.5 Flash (multimodal, tool calling) et retourne le JSON brut — non sanitisé. */
export async function parseRecipeFromContent(
  geminiApiKey: string,
  content: InstagramContent,
  /**
   * `reinforceFrench` : la MÊME extraction est rejouée une fois avec une
   * consigne de langue durcie quand la fiche produite contenait encore du
   * texte source non traduit. Ce n'est jamais un appel "traduction seule".
   */
  opts: { reinforceFrench?: boolean } = {},
): Promise<Record<string, unknown>> {
  const textLines = [
    content.caption ? `Légende du post : « ${content.caption} »` : "Aucune légende disponible.",
    content.transcript
      ? `Transcription audio : « ${content.transcript} »`
      : "Transcription audio indisponible pour ce post.",
    "Reconstitue la fiche recette complète à partir de ces éléments et de la miniature ci-jointe (si présente).",
    // Règle de langue — même pipeline IA : la traduction éventuelle est faite
    // par cet appel, jamais par un second passage (voir recipe-language.ts).
    buildLanguageDirective(
      detectLanguage(content.caption, content.transcript),
      opts.reinforceFrench === true,
    ),
  ];
  const messageContent: unknown[] = [{ type: "text", text: textLines.join("\n\n") }];
  if (content.imageB64 && content.imageMime) {
    messageContent.push({
      type: "image_url",
      image_url: { url: `data:${content.imageMime};base64,${content.imageB64}` },
    });
  }

  const message = await askGemini(
    {
      messages: [
        { role: "system", content: RECIPE_SYSTEM_PROMPT },
        { role: "user", content: messageContent },
      ],
      tool: RECIPE_TOOL,
    },
    geminiApiKey,
  ).catch((e) => {
    throw new RecipeImportError(e.status === AI_TIMEOUT ? "timeout" : "ai_error", e.message);
  });
  const recipe = toolArguments(message);
  if (!recipe) {
    throw new RecipeImportError(
      "ai_error",
      "L'IA n'a pas pu reconstituer cette recette. Réessaie avec un autre post.",
    );
  }
  return recipe;
}
