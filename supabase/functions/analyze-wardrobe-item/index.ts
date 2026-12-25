// Analyse Vision d'une photo de vêtement pour préremplir la fiche d'ajout
// du Dressing (formulaire adaptatif Phase 4.1). Réutilise EXACTEMENT le
// pattern IA déjà en production (scan-exercise / estimate-body-fat-photo) :
// Gemini 2.5 Flash (GEMINI_API_KEY) en priorité, GPT-4o (OPENAI_API_KEY) en
// fallback — aucun nouveau fournisseur externe, aucune clé côté client.
//
// Contrat : l'IA PROPOSE, l'utilisateur VALIDE (cf. Phase 4 — règle
// fondamentale). Chaque propriété est retournée avec une confiance 0..1 ;
// le seuillage (préremplir / signaler / laisser vide) est appliqué côté
// client (src/hooks/useWardrobe.ts). Cette fonction ne fait que produire
// une proposition validée structurellement — jamais une valeur hors des
// listes autorisées (anti-hallucination), jamais hors de la contrainte DB
// wardrobe_items.category_check. La TAILLE n'est jamais demandée à l'IA —
// elle reste une saisie 100% utilisateur (cf. §4 de la mission).
//
// Vocabulaire aligné sur src/lib/wardrobe/taxonomy.ts (dupliqué ici car
// cette fonction tourne en Deno, runtime séparé du bundle frontend — même
// convention que les autres Edge Functions du repo).
//
// Retourne TOUJOURS HTTP 200 — les erreurs sont dans { error: "..." }
// (jamais de fiche inventée dans ce cas ; le client bascule sur l'ajout
// manuel Phase 3, intégralement fonctionnel sans IA).
import { askGeminiOrOpenAi, toolArguments } from "../_shared/ai.ts";
import {
  imageDataUri,
  limitPerHour,
  readBody,
  requireUser,
  serve,
  UserError,
} from "../_shared/edge.ts";

// ─── Listes autorisées (anti-hallucination) ─────────────────────────────────
// `category` DOIT correspondre exactement à wardrobe_items_category_check.

const CATEGORIES = ["top", "bottom", "outerwear", "shoes", "accessory"] as const;

// Miroir de src/lib/wardrobe/taxonomy.ts WARDROBE_SUBCATEGORIES (valeurs uniquement).
const SUBCATEGORIES = [
  "tshirt",
  "polo",
  "chemise",
  "sweat",
  "pull",
  "cardigan",
  "debardeur",
  "haut_bikini",
  "maillot_une_piece",
  "jean",
  "pantalon",
  "chino",
  "jogging",
  "jupe",
  "legging",
  "short",
  "short_bain",
  "boxer_bain",
  "slip_bain",
  "bas_bikini",
  "veste",
  "blouson",
  "manteau",
  "parka",
  "doudoune",
  "sneakers",
  "running",
  "mocassins",
  "bottines",
  "sandales",
  "ville",
  "casquette",
  "bonnet",
  "ceinture",
  "montre",
  "sac",
  "echarpe",
] as const;

const PATTERNS = ["uni", "rayures", "carreaux", "imprime", "logo", "graphique", "texture"] as const;
const FITS = ["slim", "ajustee", "droite", "regular", "oversize", "ample"] as const;
const FORMALITIES = ["casual", "smart_casual", "formal", "sport"] as const;
const SEASONS = ["printemps", "ete", "automne", "hiver"] as const;
const SLEEVE_LENGTHS = ["sans_manches", "courtes", "longues"] as const;
const USAGES = ["quotidien", "sport", "habille", "baignade"] as const;

// Vocabulaire couleur canonique — DOIT être le même mot que celui utilisé
// dans `description` (cf. SYSTEM_PROMPT règle 7 + incohérence corrigée en
// Phase 4.1 : "Shorts gris foncé unis" vs primary_color "noir").
const COLORS = [
  "noir",
  "blanc",
  "gris",
  "gris foncé",
  "gris clair",
  "bleu marine",
  "bleu clair",
  "bleu",
  "beige",
  "marron",
  "vert",
  "rouge",
  "jaune",
  "orange",
  "rose",
  "violet",
  "bordeaux",
] as const;

// ─── Tool definition — sortie structurée, une propriété = une confiance ────

const ANALYSIS_TOOL = {
  type: "function",
  function: {
    name: "save_wardrobe_analysis",
    description:
      "Enregistrer l'analyse visuelle d'une pièce de dressing (vêtement, chaussure ou accessoire) à partir d'une photo, avec un niveau de confiance par propriété.",
    parameters: {
      type: "object",
      properties: {
        category: { type: "string", enum: [...CATEGORIES], description: "Catégorie DB exacte." },
        category_confidence: { type: "number", description: "0..1" },
        subcategory: {
          type: "string",
          enum: [...SUBCATEGORIES],
          description:
            "Type précis EXACT parmi la liste fournie. Omettre si aucun ne correspond raisonnablement.",
        },
        subcategory_confidence: { type: "number", description: "0..1" },
        primary_color: {
          type: "string",
          enum: [...COLORS],
          description:
            "Couleur principale — DOIT être exactement le même mot que celui utilisé dans `description` si une couleur y est mentionnée.",
        },
        primary_color_confidence: { type: "number", description: "0..1" },
        secondary_colors: {
          type: "array",
          items: { type: "string", enum: [...COLORS] },
          description: "Couleurs secondaires visibles. Tableau vide si aucune.",
        },
        pattern: { type: "string", enum: [...PATTERNS], description: "Motif dominant." },
        pattern_confidence: { type: "number", description: "0..1" },
        material: {
          type: "string",
          description:
            "Matière la plus probable (ex: coton, denim, laine, cuir, polyester, maille). Estimation visuelle uniquement — jamais certaine.",
        },
        material_confidence: {
          type: "number",
          description:
            "0..1 — une photo ne permet quasiment jamais de dépasser une confiance modérée pour la matière.",
        },
        fit: {
          type: "string",
          enum: [...FITS],
          description: "Coupe si raisonnablement visible sur la photo, sinon omettre.",
        },
        fit_confidence: { type: "number", description: "0..1" },
        sleeve_length: {
          type: "string",
          enum: [...SLEEVE_LENGTHS],
          description:
            "Longueur de manches — UNIQUEMENT pertinent pour un haut (category=top). Omettre sinon.",
        },
        sleeve_length_confidence: { type: "number", description: "0..1" },
        formality: {
          type: "string",
          enum: [...FORMALITIES],
          description: "Registre vestimentaire dominant.",
        },
        formality_confidence: { type: "number", description: "0..1" },
        seasons: {
          type: "array",
          items: { type: "string", enum: [...SEASONS] },
          description: "Saisons plausibles pour cette pièce (peut en contenir plusieurs).",
        },
        usage: {
          type: "array",
          items: { type: "string", enum: [...USAGES] },
          description:
            "Usage(s) probable(s) — jamais une catégorie, un attribut. 'baignade' pour tout maillot de bain/bikini.",
        },
        usage_confidence: { type: "number", description: "0..1" },
        description: {
          type: "string",
          description: "Une phrase courte et factuelle décrivant la pièce, sans texte marketing.",
        },
      },
      required: ["category", "category_confidence", "description"],
      additionalProperties: false,
    },
  },
};

const SYSTEM_PROMPT = `Tu es un assistant d'analyse VISUELLE d'une pièce de dressing (vêtement, chaussure ou accessoire) à partir d'une seule photo.

RÈGLES ABSOLUES :
1. Réponds STRICTEMENT via l'outil fourni, en français.
2. "category" DOIT être exactement une des valeurs autorisées — n'invente jamais de catégorie. "Sport" n'est JAMAIS une catégorie : c'est une valeur possible de "usage" uniquement.
3. Chaque propriété doit être accompagnée d'une confiance 0..1 honnête. Une photo ne permet PAS toujours d'identifier la matière, la coupe ou le sous-type avec certitude : dans ce cas, indique une confiance basse plutôt que d'inventer une valeur précise.
4. Si une propriété n'est pas raisonnablement déterminable, omets-la plutôt que de deviner. "sleeve_length" (manches) ne concerne QUE les hauts (category=top) — ne le renseigne jamais pour un bas, une veste, une chaussure ou un accessoire.
5. Ne devine JAMAIS une taille — cette fonction n'a pas de champ taille, ne mentionne aucune taille dans "description".
6. La description est une seule phrase factuelle (ex: "Chemise Oxford bleu clair à coupe ajustée."), jamais de ton publicitaire.
7. RÈGLE DE COHÉRENCE COULEUR (important) : si "description" mentionne une couleur, "primary_color" DOIT être exactement ce même mot de couleur (parmi la liste autorisée). N'utilise jamais deux couleurs différentes entre "description" et "primary_color" pour la même pièce.
8. N'identifie jamais une personne, un visage, ou tout élément hors du vêtement photographié.`;

// ─── Validation de la réponse ────────────────────────────────────────────────

const confidence = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;

const oneOf = <T extends string>(allowed: readonly T[], v: unknown): T | null =>
  allowed.includes(v as T) ? (v as T) : null;

const someOf = <T extends string>(allowed: readonly T[], v: unknown): T[] =>
  Array.isArray(v) ? v.filter((x) => allowed.includes(x)) : [];

const normalizeFr = (v: string): string =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/**
 * Couleur principale, cohérente avec la description : si celle-ci mentionne une autre couleur
 * autorisée, c'est elle qui l'emporte (c'est ce que lit l'utilisateur) et la confiance est plafonnée.
 */
function primaryColor(raw: Record<string, unknown>, description: string) {
  const stated =
    typeof raw.primary_color === "string" ? oneOf(COLORS, normalizeFr(raw.primary_color)) : null;
  const score = confidence(raw.primary_color_confidence);
  const text = normalizeFr(description);
  const mentioned = COLORS.find((c) => text.includes(normalizeFr(c)));
  if (!mentioned || (stated && normalizeFr(stated) === normalizeFr(mentioned))) {
    return { color: stated, score };
  }
  return { color: mentioned, score: Math.min(score, 0.6) };
}

/** Valide strictement la réponse de l'IA : jamais de valeur hors liste. `null` si l'essentiel manque. */
function validateAnalysis(raw: Record<string, unknown> | null) {
  const category = oneOf(CATEGORIES, raw?.category);
  const description =
    typeof raw?.description === "string" ? raw.description.trim().slice(0, 200) : "";
  if (!raw || !category || !description) return null;

  const { color, score } = primaryColor(raw, description);
  // Les manches n'ont de sens que pour un haut.
  const sleeveLength = category === "top" ? oneOf(SLEEVE_LENGTHS, raw.sleeve_length) : null;
  const material = typeof raw.material === "string" ? raw.material.trim().slice(0, 60) : "";

  return {
    category,
    category_confidence: confidence(raw.category_confidence),
    subcategory: oneOf(SUBCATEGORIES, raw.subcategory),
    subcategory_confidence: confidence(raw.subcategory_confidence),
    primary_color: color,
    primary_color_confidence: score,
    secondary_colors: (Array.isArray(raw.secondary_colors) ? raw.secondary_colors : [])
      .filter((c) => typeof c === "string" && oneOf(COLORS, normalizeFr(c)))
      .slice(0, 4),
    pattern: oneOf(PATTERNS, raw.pattern),
    pattern_confidence: confidence(raw.pattern_confidence),
    material: material || null,
    material_confidence: confidence(raw.material_confidence),
    fit: oneOf(FITS, raw.fit),
    fit_confidence: confidence(raw.fit_confidence),
    sleeve_length: sleeveLength,
    sleeve_length_confidence: sleeveLength ? confidence(raw.sleeve_length_confidence) : 0,
    formality: oneOf(FORMALITIES, raw.formality),
    formality_confidence: confidence(raw.formality_confidence),
    seasons: someOf(SEASONS, raw.seasons),
    usage: someOf(USAGES, raw.usage),
    usage_confidence: confidence(raw.usage_confidence),
    description,
  };
}

serve(
  "analyze-wardrobe-item",
  {
    crash: "Erreur inattendue lors de l'analyse. Tu peux compléter manuellement.",
    alwaysOk: true,
  },
  async (req) => {
    const { supa, userId } = await requireUser(req);
    const countUse = await limitPerHour(supa, userId, "analyze_wardrobe_item", 20);

    const body = await readBody(req);
    const image = imageDataUri(body.image_base64, body.mime_type);

    const message = await askGeminiOrOpenAi(
      {
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              { type: "text", text: "Analyse cette pièce de dressing et préremplis sa fiche." },
              { type: "image_url", image_url: { url: image } },
            ],
          },
        ],
        tool: ANALYSIS_TOOL,
        timeoutMs: 30_000,
      },
      512,
    );
    const analysis = validateAnalysis(toolArguments(message));
    if (!analysis) {
      throw new UserError("Analyse impossible. Tu peux compléter les informations manuellement.");
    }

    await countUse();
    return { analysis };
  },
);
