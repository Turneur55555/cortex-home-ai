// Analyse une photo de machine/exercice → propose top 3 exercices du catalogue.
// Retourne TOUJOURS HTTP 200 — erreurs dans { error: "..." }.
import { askGemini, toolArguments } from "../_shared/ai.ts";
import {
  imageDataUri,
  limitPerHour,
  readBody,
  requireUser,
  serve,
  UserError,
} from "../_shared/edge.ts";

const TOOL = {
  type: "function",
  function: {
    name: "suggest_exercises",
    description:
      "Propose les 3 exercices les plus probables vus sur la photo (machine de salle, équipement libre, ou mouvement).",
    parameters: {
      type: "object",
      properties: {
        detected_machine: {
          type: "string",
          description:
            "Nom court de la machine / équipement identifié (ex: 'Leg press 45°', 'Câble basse poulie'). Vide si flou.",
        },
        suggestions: {
          type: "array",
          minItems: 1,
          maxItems: 3,
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Nom EXACT depuis le catalogue fourni." },
              group: {
                type: "string",
                description: "Groupe musculaire EXACT depuis le catalogue.",
              },
              confidence: { type: "number", description: "0..1" },
              reason: { type: "string", description: "1 phrase justificative." },
            },
            required: ["name", "group", "confidence"],
            additionalProperties: false,
          },
        },
      },
      required: ["suggestions"],
      additionalProperties: false,
    },
  },
};

function buildSystemPrompt(catalog: { name: string; group: string }[]): string {
  const list = catalog.map((e) => `- ${e.name} [${e.group}]`).join("\n");
  return `Tu es un coach sportif expert capable de reconnaître machines et exercices de musculation.

Analyse la photo (machine de salle, banc, câble, mouvement, etc.) et propose les 3 exercices les PLUS PROBABLES réalisables avec cet équipement.

RÈGLE ABSOLUE : tu DOIS choisir parmi la liste suivante UNIQUEMENT, en reprenant le name et group EXACTS (caractères, accents, casse) :

${list}

Si plusieurs exercices sont plausibles sur la même machine (ex: poulie haute → tirage vertical large / serrée / neutre), propose-les classés par probabilité décroissante. Si rien ne correspond, renvoie quand même les 3 plus proches avec confidence faible.`;
}

serve(
  "scan-exercise",
  { crash: "Erreur interne. Réessaie plus tard.", alwaysOk: true },
  async (req) => {
    const { supa, userId } = await requireUser(req);
    const countUse = await limitPerHour(supa, userId, "scan_exercise", 30);

    const body = await readBody(req);
    const image = imageDataUri(body.image_base64, body.mime_type);
    const catalog = (Array.isArray(body.catalog) ? body.catalog : [])
      .filter((e) => typeof e?.name === "string" && typeof e?.group === "string")
      .slice(0, 300)
      .map((e) => ({ name: e.name as string, group: e.group as string }));
    if (catalog.length === 0) throw new UserError("Catalogue manquant.");

    const message = await askGemini({
      messages: [
        { role: "system", content: buildSystemPrompt(catalog) },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Quels exercices peut-on faire sur cet équipement ? Propose le top 3 du catalogue.",
            },
            { type: "image_url", image_url: { url: image } },
          ],
        },
      ],
      tool: TOOL,
    });
    const answer = toolArguments(message);
    const suggested = Array.isArray(answer?.suggestions) ? answer.suggestions : [];
    if (suggested.length === 0) {
      throw new UserError(
        "L'IA n'a pas identifié l'équipement. Essaie une photo plus nette et bien cadrée.",
      );
    }

    // Seuls les exercices du catalogue sont retenus (anti-hallucination).
    const names = new Set(catalog.map((e) => e.name));
    const suggestions = suggested
      .filter((s) => names.has(s?.name))
      .slice(0, 3)
      .map((s) => ({
        name: s.name,
        group: s.group,
        confidence: typeof s.confidence === "number" ? Math.max(0, Math.min(1, s.confidence)) : 0.5,
        reason: typeof s.reason === "string" ? s.reason.slice(0, 200) : undefined,
      }));
    if (suggestions.length === 0) {
      throw new UserError(
        "Aucune correspondance fiable dans le catalogue. Recherche manuellement.",
      );
    }

    await countUse();
    const machine = answer?.detected_machine;
    return {
      suggestions,
      detected_machine: typeof machine === "string" ? machine.slice(0, 100) : undefined,
    };
  },
);
