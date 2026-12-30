// Analyse une photo de repas → retourne la liste de chaque aliment identifié avec ses macros, et sa place
// sur l'image. Une étiquette nutritionnelle photographiée se recopie au lieu de s'estimer.
// Gemini 2.5 Flash, puis GPT-4o en secours. Retourne TOUJOURS HTTP 200 : les erreurs sont dans { error }.
import { askGeminiOrOpenAi, toolArguments } from "../_shared/ai.ts";
import {
  imageDataUri,
  limitPerHour,
  readBody,
  requireUser,
  serve,
  UserError,
} from "../_shared/edge.ts";
import { knownFoodsPrompt, sanitizeKnownFoods } from "../_shared/known-foods.ts";
import { mealResult, mealTool, readMealAnswer } from "../_shared/meal-analysis.ts";
import { PHOTO_ITEM_SCHEMA } from "../_shared/meal-items.ts";
import { LABEL_SCHEMA, labelAsItem, sanitizeLabel } from "../_shared/product-label.ts";

const MEAL_TOOL = mealTool(
  {
    tool: "Enregistrer la liste détaillée de chaque aliment identifié dans l'assiette, ou l'étiquette lue",
    meal: "Type de repas le plus probable selon le contenu",
    items:
      "Liste de CHAQUE ingrédient identifié séparément — jamais un plat ou une préparation composée " +
      "regroupés en une seule entrée. Un ingrédient = une entrée (ex. le poulet, la panure, la sauce " +
      "soja et le riz d'un poulet karaage sont 4 entrées distinctes, jamais une seule). Vide pour une " +
      "étiquette.",
  },
  {
    kind: {
      type: "string",
      enum: ["repas", "etiquette"],
      description:
        "Ce que montre la photo : de la nourriture, ou le tableau des valeurs d'un emballage",
    },
    label: LABEL_SCHEMA,
  },
  { itemSchema: PHOTO_ITEM_SCHEMA, minItems: 0, required: ["kind", "items"] },
);

const SYSTEM_PROMPT = `Tu es un nutritionniste expert en analyse visuelle de repas.

DEUX CAS, À TRANCHER D'ABORD (champ kind) :
- "etiquette" : la photo montre surtout le tableau nutritionnel d'un emballage. N'estime rien et ne décompose
  rien : RECOPIE dans label les valeurs imprimées pour 100 g ou 100 ml (jamais celles de la portion), en kcal
  et jamais en kJ, avec le nom et la marque s'ils se lisent. Laisse items vide.
- "repas" : tout le reste, y compris un produit photographié de face. Suis alors les règles ci-dessous.

PLACE SUR LA PHOTO : pour chaque aliment VISIBLE, donne x et y, le point au milieu de cet aliment, en
millièmes de la largeur (x : 0 à gauche, 1000 à droite) et de la hauteur (y : 0 en haut, 1000 en bas). Un
ingrédient qui ne se voit pas (huile de cuisson, sel) n'a ni x ni y.

RÈGLE PRINCIPALE — DÉCOMPOSITION MAXIMALE PAR INGRÉDIENT :
Il est INTERDIT de retourner un plat ou une préparation composée comme un seul élément. Chaque ingrédient
identifiable ou raisonnablement estimable doit être une entrée séparée, avec son propre nom, sa propre
masse estimée (grammes) et ses propres macros (kcal, protéines, glucides, lipides). Tu dois privilégier une
granularité PAR INGRÉDIENT, jamais par plat ni par préparation.

Interdit (élément unique représentant tout un plat) :
- "Poulet karaage avec sauce soja"
- "Curry vert au cabillaud"
- "Burger avec frites"

Attendu (décomposition en ingrédients) :
- Poulet karaage → ["Poulet", "Panure / farine / fécule", "Huile de cuisson absorbée", "Sauce soja",
  "Sauce sucrée", "Riz", "Chou", "Carotte", "Mayonnaise / sauce de salade"] selon ce qui est réellement
  visible, indiqué par l'utilisateur ou raisonnablement déductible de la préparation.
- Curry vert → ["Cabillaud", "Lait de coco", "Pâte / sauce curry vert", "Pousses de bambou", "Poivron",
  "Courgette", "Basilic / herbes", "Riz"] selon ce qui est présent.
- Assiette de sushis → ["5 sushis saumon", "3 maki concombre", "wasabi"]
- Repas équilibré → ["Poulet grillé 150 g", "Riz blanc cuit 180 g", "Haricots verts 80 g"]
- Petit-déjeuner → ["Flocons d'avoine 60 g", "Lait demi-écrémé 150 ml", "Banane 120 g"]

Sauces : sépare TOUJOURS les sauces identifiables (ex. "Sauce soja", "Mayonnaise", "Sauce teriyaki") en
entrées propres, avec leur propre masse et macros estimées séparément — ne les fusionne jamais dans
l'aliment principal.

Ingrédients non visibles directement (huile de cuisson, panure, fécule, etc.) : ajoute-les comme entrées
séparées lorsqu'ils sont raisonnablement nécessaires à la préparation et nutritionnellement significatifs
(ex. friture, panure). Reste conservateur sur leur quantité et n'invente pas d'ingrédient précis sans indice
suffisant (visuel ou textuel).

Cohérence globale : la somme des masses/macros de tous les ingrédients doit rester cohérente avec la
portion globale observée sur la photo (ne double pas la taille du plat en multipliant les entrées).

Méthode par ingrédient :
1. Estime la masse en grammes (repères : assiette ~25 cm, fourchette ~20 cm).
2. Applique les valeurs /100 g de la table CIQUAL.
3. Calcule kcal + protéines + glucides + lipides pour cette masse estimée.
4. Renvoie aussi cette masse (grams) : c'est elle qui sera enregistrée comme poids de référence.

Si un ingrédient est ambigu, prends la valeur moyenne et baisse confidence.
Retourne STRICTEMENT du JSON via tool calling. Tout le texte en FRANÇAIS.`;

const CONTEXT_INSTRUCTIONS = `L'utilisateur a décrit son plat avant l'analyse. Ce texte sert à t'aider à comprendre le plat et à
identifier CORRECTEMENT ses ingrédients — il est PRIORITAIRE sur ce que tu crois voir sur la photo : si
l'utilisateur nomme explicitement un aliment ou un ingrédient (ex. « curry vert au cabillaud »), utilise CET
ingrédient (le cabillaud) même s'il ressemble visuellement à autre chose (ex. ne jamais l'identifier comme
du poulet).

Le contexte utilisateur ne doit JAMAIS devenir le nom d'un élément unique représentant tout le repas
(ex. ne retourne jamais "Curry vert au cabillaud" comme une seule entrée) : utilise-le pour nommer/corriger
les ingrédients individuels (le poisson, la sauce curry, le lait de coco, etc.), puis décompose le reste du
plat normalement en ingrédients séparés à partir de la photo.
Utilise la photo pour repérer les AUTRES ingrédients non mentionnés et pour estimer les portions/macros.
N'invente pas d'ingrédient qui n'est ni visible sur la photo ni mentionné dans la description, ni
raisonnablement déductible de la préparation décrite.`;

serve(
  "scan-meal",
  { crash: "Erreur inattendue lors de l'analyse. Réessaie.", alwaysOk: true },
  async (req) => {
    const { supa, userId } = await requireUser(req);
    const countUse = await limitPerHour(supa, userId, "scan_meal", 20);

    const body = await readBody(req);
    const image = imageDataUri(body.image_base64, body.mime_type);
    const knownFoods = sanitizeKnownFoods(body.known_foods);
    const context =
      typeof body.user_context === "string" ? body.user_context.trim().slice(0, 300) : "";

    const message = await askGeminiOrOpenAi(
      {
        messages: [
          {
            role: "system",
            content: [
              SYSTEM_PROMPT,
              context ? CONTEXT_INSTRUCTIONS : "",
              knownFoodsPrompt(knownFoods),
            ]
              .filter(Boolean)
              .join("\n\n"),
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: context
                  ? `Description du plat par l'utilisateur : « ${context} »\nDécompose ce plat en CHAQUE ingrédient distinct (en priorisant cette description pour les identifier correctement, sans jamais nommer un seul élément pour tout le plat) et donne pour chacun sa masse estimée (grammes) avec ses macros.`
                  : "Si c'est une étiquette nutritionnelle, recopie-la. Sinon, décompose ce plat en CHAQUE ingrédient distinct (jamais un seul élément par plat) et donne pour chacun sa masse estimée (grammes) avec ses macros.",
              },
              { type: "image_url", image_url: { url: image } },
            ],
          },
        ],
        tool: MEAL_TOOL,
      },
      // Une assiette décomposée ingrédient par ingrédient dépasse vite 1 024 jetons.
      2048,
    );
    const raw = toolArguments(message);
    if (raw?.kind === "etiquette") {
      const label = sanitizeLabel(raw.label);
      if (!label) {
        throw new UserError(
          "Je n'arrive pas à lire cette étiquette. Rapproche-toi du tableau des valeurs.",
        );
      }
      await countUse();
      // `items` : la même chose en aliment, pour une version de l'application restée en cache.
      return { label, items: [labelAsItem(label)], confidence: 1 };
    }

    const answer = readMealAnswer(message);
    if (!answer) {
      throw new UserError(
        "L'IA n'a pas pu analyser cette image. Essaie avec une photo plus nette et mieux éclairée.",
      );
    }

    const result = await mealResult(supa, answer, knownFoods, 0.7);
    await countUse();
    return result;
  },
);
