// Analyse les noms d'exercices personnalisés et identifie leurs groupes musculaires via Gemini.
import { askGemini, toolArguments } from "../_shared/ai.ts";
import {
  limitPerHour,
  promptText,
  readBody,
  requireUser,
  serve,
  UserError,
} from "../_shared/edge.ts";

const VALID_MUSCLES = [
  "pectoraux",
  "dos",
  "epaules",
  "biceps",
  "triceps",
  "abdos",
  "obliques",
  "quadriceps",
  "ischio",
  "fessiers",
  "mollets",
  "trapeze",
  "avant-bras",
  "lombaires",
];

const TOOL = {
  type: "function",
  function: {
    name: "save_muscle_analysis",
    description: "Enregistrer l'analyse musculaire des exercices",
    parameters: {
      type: "object",
      properties: {
        results: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Nom de l'exercice (identique à l'entrée)" },
              muscles: {
                type: "array",
                items: { type: "string" },
                description: "Groupes musculaires principaux",
              },
            },
            required: ["name", "muscles"],
          },
        },
      },
      required: ["results"],
      additionalProperties: false,
    },
  },
};

serve("analyze-exercise-muscles", { crash: "Erreur lors de l'analyse" }, async (req) => {
  const { supa, userId } = await requireUser(req);
  const countUse = await limitPerHour(supa, userId, "analyze_exercise_muscles", 60);

  const { exercises: rawNames } = await readBody(req);
  if (!Array.isArray(rawNames) || rawNames.length === 0 || rawNames.length > 20) {
    throw new UserError("Envoie entre 1 et 20 noms d'exercices");
  }
  const exercises = rawNames.map((n) => promptText(n, 150)).filter((n) => n.length >= 2);
  if (exercises.length === 0) throw new UserError("Aucun nom valide");

  const prompt = `Tu es un expert en anatomie et en musculation. Pour chaque exercice ci-dessous, identifie les groupes musculaires principaux sollicités.

Groupes disponibles : ${VALID_MUSCLES.join(", ")}.

Règles :
- Retourne 1 à 4 muscles par exercice (les plus sollicités uniquement).
- Si l'exercice est du cardio pur (course, vélo, rameur, corde à sauter…), retourne ["cardio_skip"] (sera ignoré dans le calcul de fatigue musculaire).
- Utilise EXACTEMENT les noms de la liste ci-dessus (accent et tiret inclus : "avant-bras", "ischio", "epaules" sans accent).
- Sois précis : "Développé couché" → ["pectoraux","triceps","epaules"], "Squat" → ["quadriceps","fessiers"].

Exercices à analyser :
${exercises.map((n, i) => `${i + 1}. ${n}`).join("\n")}`;

  const message = await askGemini({
    messages: [{ role: "user", content: prompt }],
    tool: TOOL,
    timeoutMs: 30_000,
  });
  const results = toolArguments(message)?.results as
    | Array<{ name: string; muscles?: string[] }>
    | undefined;
  if (!results) throw new UserError("Réponse IA invalide", 502);

  await countUse();
  return {
    results: results.map((r) => ({
      name: r.name,
      muscles: (r.muscles ?? []).filter((m) => VALID_MUSCLES.includes(m)),
    })),
  };
});
