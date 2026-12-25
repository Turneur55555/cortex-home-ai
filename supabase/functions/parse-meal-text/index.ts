// Analyse un texte décrivant un repas → retourne la liste de chaque aliment identifié avec ses macros.
// Retourne TOUJOURS HTTP 200 : les erreurs sont dans { error }.
import { askGemini } from "../_shared/ai.ts";
import { limitPerHour, readBody, requireUser, serve, UserError } from "../_shared/edge.ts";
import { knownFoodsPrompt, sanitizeKnownFoods } from "../_shared/known-foods.ts";
import { mealResult, mealTool, readMealAnswer } from "../_shared/meal-analysis.ts";

const MEAL_TOOL = mealTool(
  {
    tool: "Enregistrer la liste détaillée de chaque aliment mentionné dans le texte avec ses macros",
    meal: "Type de repas le plus probable selon le contenu ou l'heure mentionnée",
    items: "Liste de chaque aliment mentionné séparément. Un aliment = une entrée.",
  },
  {
    details: {
      type: "string",
      description: "1-2 phrases résumant les aliments et quantités identifiés",
    },
  },
);

const SYSTEM_PROMPT = `Tu es un nutritionniste expert. L'utilisateur décrit oralement ce qu'il a mangé.
Identifie CHAQUE aliment séparément avec ses macros pour la portion mentionnée.

Règles :
- Si une quantité est précisée (ex: "100 g de saumon"), utilise-la exactement.
- Si aucune quantité n'est précisée, utilise une masse standard raisonnable.
- Applique les valeurs nutritionnelles /100 g de la table CIQUAL.
- Calcule kcal + protéines + glucides + lipides pour cette masse.
- Renvoie aussi cette masse (grams) : c'est elle qui sera enregistrée comme poids de référence.
- Tout le texte en FRANÇAIS.
- Retourne STRICTEMENT via tool calling, jamais de texte libre.`;

serve(
  "parse-meal-text",
  { crash: "Erreur inattendue lors de l'analyse. Réessaie.", alwaysOk: true },
  async (req) => {
    const { supa, userId } = await requireUser(req);
    const countUse = await limitPerHour(supa, userId, "parse_meal_text", 30);

    const { text, known_foods } = await readBody(req);
    if (typeof text !== "string" || text.trim().length < 3) {
      throw new UserError("Texte trop court pour être analysé.");
    }
    if (text.length > 2000) throw new UserError("Texte trop long (max 2000 caractères).");
    const knownFoods = sanitizeKnownFoods(known_foods);

    const message = await askGemini({
      messages: [
        {
          role: "system",
          content: [SYSTEM_PROMPT, knownFoodsPrompt(knownFoods)].filter(Boolean).join("\n\n"),
        },
        { role: "user", content: text },
      ],
      tool: MEAL_TOOL,
      timeoutMs: 30_000,
    });
    const answer = readMealAnswer(message);
    if (!answer) {
      throw new UserError(
        "Je n'ai pas pu identifier d'aliments dans ce texte. Précise par exemple : '100 g de poulet, 80 g de riz'.",
      );
    }

    const result = await mealResult(supa, answer, knownFoods, 0.8);
    await countUse();
    return {
      ...result,
      details: typeof answer.details === "string" ? answer.details.slice(0, 500) : undefined,
    };
  },
);
