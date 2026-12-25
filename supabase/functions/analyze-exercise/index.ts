// Analyse IA approfondie « à la demande » d'un exercice.
// Reçoit la fiche déjà calculée côté client (moteur déterministe) et renvoie
// une analyse rédigée, personnalisée et enrichie en langage naturel.
// Le client garde toujours son texte déterministe en repli : cette fonction
// n'est appelée que lorsque l'utilisateur demande l'analyse approfondie.
import { askGemini } from "../_shared/ai.ts";
import { limitPerHour, readBody, requireUser, serve, UserError } from "../_shared/edge.ts";

interface MuscleLine {
  name: string;
  role: string;
  solicitation: number;
  recovery: string;
}
interface Payload {
  exercise?: string;
  objective?: string;
  generic_model?: boolean;
  muscles?: MuscleLine[];
  physical_impact?: Array<{ trait: string; score: number }>;
  comparison?: {
    state?: string;
    prs?: string[];
    metrics?: Array<{
      key: string;
      current: number | null;
      previous: number | null;
      delta_pct: number | null;
    }>;
  };
  recommendations?: string[];
  imbalances?: string[];
  relevance?: { stars?: number; label?: string };
}

serve("analyze-exercise", { crash: "Erreur lors de l'analyse" }, async (req) => {
  const { supa, userId } = await requireUser(req);
  const countUse = await limitPerHour(supa, userId, "analyze_exercise", 20);

  const body = (await readBody(req)) as Payload;
  if (!body.exercise) throw new UserError("Exercice manquant");

  const muscles = (body.muscles ?? [])
    .map(
      (m) =>
        `  - ${m.name} (${m.role}, sollicitation ${m.solicitation}/100, récupération : ${m.recovery})`,
    )
    .join("\n");
  const impact = (body.physical_impact ?? []).map((t) => `${t.trait} ${t.score}/100`).join(", ");
  const metrics = (body.comparison?.metrics ?? [])
    .map(
      (mt) =>
        `${mt.key} : ${mt.previous ?? "—"} → ${mt.current ?? "—"}${mt.delta_pct != null ? ` (${mt.delta_pct >= 0 ? "+" : ""}${mt.delta_pct}%)` : ""}`,
    )
    .join(" | ");
  const prs = (body.comparison?.prs ?? []).join(", ");
  const recos = (body.recommendations ?? []).map((r) => `  - ${r}`).join("\n");
  const imbalances = (body.imbalances ?? []).map((i) => `  - ${i}`).join("\n");

  const prompt = `Tu es un coach de musculation expert, précis et bienveillant. À partir des données pré-calculées ci-dessous, rédige en FRANÇAIS une analyse personnalisée de cet exercice pour l'utilisateur.

Consignes de style :
- 4 à 6 phrases, ton direct et motivant, à la deuxième personne ("tu").
- Prose fluide, AUCUN titre, AUCUNE puce, AUCun markdown.
- Ne réinvente pas de chiffres : appuie-toi uniquement sur les données fournies.
- Explique le "pourquoi" (progression/stagnation/régression) et termine par la priorité concrète la plus utile.

EXERCICE : ${body.exercise}
Objectif de l'utilisateur : ${body.objective ?? "non précisé"}
${body.generic_model ? "(Exercice non reconnu : modèle biomécanique générique.)" : ""}
Pertinence : ${body.relevance?.stars ?? "?"}/5 (${body.relevance?.label ?? ""})
Muscles :
${muscles || "  - (non déterminés)"}
Aspects physiques développés : ${impact || "non déterminés"}
État de progression : ${body.comparison?.state ?? "inconnu"}
Évolution des métriques : ${metrics || "pas d'historique"}
Records battus : ${prs || "aucun"}
Recommandations calculées :
${recos || "  - aucune"}
Déséquilibres détectés :
${imbalances || "  - aucun"}`;

  const { content } = await askGemini({ messages: [{ role: "user", content: prompt }] });
  if (!content) throw new UserError("Réponse IA invalide", 502);

  await countUse();
  return { text: content.trim() };
});
