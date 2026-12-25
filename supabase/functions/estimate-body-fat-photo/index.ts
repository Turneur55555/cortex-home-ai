// Estime une FOURCHETTE de Body Fat à partir de 2-3 photos corporelles
// standardisées (face + profil, dos optionnel). Réutilise EXACTEMENT le
// pattern IA déjà en production (scan-meal/analyze-pdf) : Gemini 2.5 Flash
// (GEMINI_API_KEY) en priorité, GPT-4o (OPENAI_API_KEY) en fallback —
// aucun nouveau fournisseur externe.
//
// Contrat de sortie STRICT : jamais un nombre unique. Le modèle DOIT
// renvoyer une fourchette (minPercent/maxPercent) — voir TOOL ci-dessous,
// `additionalProperties: false` + `required` interdisent toute réponse
// hors-schéma. Aucun diagnostic médical, aucune identification de la
// personne — instructions explicites dans SYSTEM_PROMPT.
//
// Retourne TOUJOURS HTTP 200 — les erreurs sont dans { error: "..." } ou
// { status: "failed"/"insufficient_quality" } (jamais un Body Fat inventé
// dans ces cas, voir lib/fitness/bodyFatPhotoEstimate.ts côté client qui
// normalise cette réponse).
import { askGeminiOrOpenAi, toolArguments } from "../_shared/ai.ts";
import {
  imageDataUri,
  limitPerHour,
  readBody,
  requireUser,
  serve,
  UserError,
} from "../_shared/edge.ts";

// ─── Tool definition — fourchette obligatoire, jamais un point unique ────────

const ESTIMATE_TOOL = {
  type: "function",
  function: {
    name: "save_estimate",
    description:
      "Enregistrer une estimation de Body Fat en FOURCHETTE à partir de photos corporelles. Ne jamais renvoyer un pourcentage unique — toujours une fourchette réaliste reflétant l'incertitude d'une analyse visuelle.",
    parameters: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["success", "insufficient_quality"],
          description:
            "'insufficient_quality' si le corps n'est pas suffisamment visible, l'éclairage/cadrage rendent l'estimation non fiable, ou une vue essentielle manque.",
        },
        minPercent: {
          type: "number",
          description:
            "Borne basse de la fourchette de Body Fat estimée (%). Null si status = insufficient_quality.",
        },
        maxPercent: {
          type: "number",
          description:
            "Borne haute de la fourchette de Body Fat estimée (%). Null si status = insufficient_quality.",
        },
        warnings: {
          type: "array",
          items: { type: "string" },
          description:
            "Limites de l'estimation ou raisons de qualité insuffisante, en français, sans jargon médical.",
        },
      },
      required: ["status", "warnings"],
      additionalProperties: false,
    },
  },
};

const SYSTEM_PROMPT = `Tu es un assistant d'estimation VISUELLE et INDICATIVE de la composition corporelle à partir de photos.

RÈGLES ABSOLUES :
1. Tu ne fournis JAMAIS un pourcentage unique — TOUJOURS une fourchette (minPercent/maxPercent) reflétant l'incertitude réelle d'une simple analyse visuelle. Une fourchette de moins de 3 points de pourcentage n'est pas crédible pour ce type d'analyse.
2. Tu ne poses AUCUN diagnostic médical, ne mentionnes jamais : obésité pathologique, troubles alimentaires, hormones, maladies, rétention d'eau, santé mentale, dysmorphie. Tu estimes uniquement une composition corporelle visuelle avec incertitude.
3. Tu n'identifies JAMAIS la personne — ignore le visage, ne décris aucun trait identifiant, ne commente jamais l'apparence hors composition corporelle.
4. Si le corps n'est pas suffisamment visible (cadrage, vêtements, luminosité, angle), retourne status="insufficient_quality" avec minPercent/maxPercent null et une explication courte dans warnings — n'invente JAMAIS une fourchette dans ce cas.
5. Réponds STRICTEMENT via l'outil fourni. Tout le texte en FRANÇAIS.`;

interface Photo {
  b64?: unknown;
  mime?: unknown;
}

serve(
  "estimate-body-fat-photo",
  { crash: "Erreur inattendue lors de l'analyse. Réessaie.", alwaysOk: true },
  async (req) => {
    const { supa, userId } = await requireUser(req);
    // Limite volontairement basse : analyse plus coûteuse (2-3 images) et plus sensible.
    const countUse = await limitPerHour(supa, userId, "estimate_body_fat_photo", 6);

    const { front, side, back } = (await readBody(req)) as Record<string, Photo | undefined>;
    const photos = [
      { label: "face", uri: imageDataUri(front?.b64, front?.mime, "Photo de face") },
      { label: "profil", uri: imageDataUri(side?.b64, side?.mime, "Photo de profil") },
      ...(back?.b64
        ? [{ label: "dos", uri: imageDataUri(back.b64, back.mime, "Photo de dos") }]
        : []),
    ];

    const message = await askGeminiOrOpenAi(
      {
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Estime une fourchette de Body Fat (%) à partir de ces ${photos.length} photo(s) corporelle(s) (${photos
                  .map((p) => p.label)
                  .join(", ")}).`,
              },
              ...photos.map((p) => ({ type: "image_url", image_url: { url: p.uri } })),
            ],
          },
        ],
        tool: ESTIMATE_TOOL,
      },
      512,
    );
    const estimate = toolArguments(message);
    if (estimate?.status !== "success" && estimate?.status !== "insufficient_quality") {
      throw new UserError(
        "L'IA n'a pas pu analyser ces photos. Réessaie avec des photos plus nettes.",
      );
    }

    await countUse();
    const percent = (v: unknown) => (typeof v === "number" ? v : null);
    return {
      status: estimate.status,
      minPercent: percent(estimate.minPercent),
      maxPercent: percent(estimate.maxPercent),
      warnings: Array.isArray(estimate.warnings)
        ? estimate.warnings.filter((w) => typeof w === "string")
        : [],
    };
  },
);
