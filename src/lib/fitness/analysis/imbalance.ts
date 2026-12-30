// ============================================================
// Détection de déséquilibres (domaine pur).
// Déduite UNIQUEMENT des données existantes : la carte de récupération
// fournit, pour chaque muscle, la dernière sollicitation. On en dérive les
// muscles négligés et les déséquilibres poussée/tirage et haut/bas du corps.
// Un exercice bloqué ou un muscle fatigué n'est pas un déséquilibre : c'est
// un conseil (recommendations.ts).
// ============================================================

import { MUSCLE_META, type MuscleId } from "../muscleMapping";
import type { RecoveryStatus } from "../recovery";
import type { Imbalance } from "./types";

export interface MuscleState {
  id: MuscleId;
  status: RecoveryStatus;
  hoursSinceLast: number | null;
}

interface ImbalanceInput {
  /** État de tous les muscles (issu de la recovery map). */
  muscles: ReadonlyArray<MuscleState>;
  /** Muscles principaux de l'exercice analysé. */
  primary: ReadonlyArray<MuscleId>;
}

const PUSH: MuscleId[] = ["pectoraux", "epaules", "triceps"];
const PULL: MuscleId[] = ["dos", "biceps", "trapeze", "avant-bras"];
const LOWER: MuscleId[] = ["quadriceps", "ischio", "fessiers", "mollets"];
const UPPER: MuscleId[] = [...PUSH, ...PULL];

const NEGLECT_HOURS = 24 * 7; // 7 jours sans stimulus = négligé.

function neglectScore(m: MuscleState): number {
  if (m.status === "unknown") return 1; // jamais entraîné (sur la fenêtre connue)
  if (m.hoursSinceLast != null && m.hoursSinceLast >= NEGLECT_HOURS) return 1;
  return 0;
}

function groupNeglect(
  byId: Map<MuscleId, MuscleState>,
  group: MuscleId[],
): { neglected: MuscleId[]; ratio: number } {
  const neglected: MuscleId[] = [];
  for (const id of group) {
    const m = byId.get(id);
    if (m && neglectScore(m) > 0) neglected.push(id);
  }
  return { neglected, ratio: group.length ? neglected.length / group.length : 0 };
}

function labels(ids: MuscleId[]): string {
  return ids.map((id) => MUSCLE_META[id].label.toLowerCase()).join(", ");
}

/** Une liste vide est une information : rien à signaler. */
export function detectImbalances(input: ImbalanceInput): Imbalance[] {
  const byId = new Map(input.muscles.map((m) => [m.id, m] as const));
  const out: Imbalance[] = [];

  // 1. Poussée vs tirage.
  const push = groupNeglect(byId, PUSH);
  const pull = groupNeglect(byId, PULL);
  if (Math.abs(push.ratio - pull.ratio) >= 0.5) {
    out.push(
      push.ratio > pull.ratio
        ? {
            severity: "warning",
            text: `Tu pousses moins que tu ne tires. En retard : ${labels(push.neglected)}.`,
            recommendation: "Ajoute de la poussée : développés, dips.",
          }
        : {
            severity: "warning",
            text: `Tu tires moins que tu ne pousses. En retard : ${labels(pull.neglected)}.`,
            recommendation:
              "Ajoute du tirage, rowing ou tractions : tes épaules et ta posture y gagnent.",
          },
    );
  }

  // 2. Haut vs bas du corps.
  const upper = groupNeglect(byId, UPPER);
  const lower = groupNeglect(byId, LOWER);
  if (lower.ratio - upper.ratio >= 0.5) {
    out.push({
      severity: "warning",
      text: `Tes jambes travaillent peu en ce moment. En retard : ${labels(lower.neglected)}.`,
      recommendation: "Au moins une séance jambes par semaine : squat, presse, soulevé de terre.",
    });
  } else if (upper.ratio - lower.ratio >= 0.6) {
    out.push({
      severity: "info",
      text: "Le haut du corps travaille peu ces derniers temps.",
      recommendation: "Glisse une séance pour le haut dans ta semaine.",
    });
  }

  // 3. Les muscles de CET exercice, laissés de côté.
  const neglectedPrimary = input.primary.filter((id) => {
    const m = byId.get(id);
    return m && neglectScore(m) > 0 && m.status !== "unknown";
  });
  if (neglectedPrimary.length > 0) {
    out.push({
      severity: "info",
      text: `Plus d'une semaine sans travailler : ${labels(neglectedPrimary)}.`,
      recommendation: "Deux fois par semaine et par muscle, c'est le rythme qui marche le mieux.",
    });
  }

  return out;
}
