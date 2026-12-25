// ============================================================
// Rang et Maîtrise d'un exercice (domaine pur, zéro React).
//
// - Rang     : niveau réel actuel, absolu, calculé par le moteur partagé avec le serveur
//              (`supabase/functions/_shared/rankEngine.ts`).
// - Maîtrise : consolidation de ce rang et progression vers le suivant (barre sous le rang).
// ============================================================

import {
  RANK_CONFIG,
  assessRank,
  clamp,
  daysBetween,
  type ExerciseFamily,
  type SessionInput,
  type SessionMetrics,
} from "../../../../supabase/functions/_shared/rankEngine.ts";
import { TOTAL_TIERS } from "@/lib/fitness/exerciseRanks";

/** Poids des composantes de la Maîtrise (total : 1). */
const MASTERY_WEIGHTS = {
  overload: 0.25,
  reps: 0.15,
  tonnageTrend: 0.15,
  frequency: 0.15,
  consistency: 0.1,
  recentPR: 0.1,
  experience: 0.1,
};

/** Fréquence hebdomadaire attendue par famille. */
const EXPECTED_WEEKLY_FREQUENCY: Record<ExerciseFamily, number> = {
  squat_presse_jambes: 1,
  deadlift_tirage_hanche: 1,
  developpe_couche: 1.5,
  developpe_militaire: 1,
  tirage_traction_dos: 1.5,
  isolation: 2,
  poids_de_corps: 1.5,
};

/** Au-delà, l'expérience ne compte plus davantage. */
const EXPERIENCE_CAP_SESSIONS = 20;

const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** Progression de la deuxième moitié sur la première : +15 % = 1. */
function trend(values: number[]): number {
  if (values.length < 2) return 0;
  const mid = Math.floor(values.length / 2);
  const before = average(values.slice(0, mid));
  const after = average(values.slice(mid));
  if (before <= 0) return after > 0 ? 1 : 0;
  return clamp((after - before) / before / 0.15, 0, 1);
}

function computeMasteryPercent(
  family: ExerciseFamily,
  recent: SessionMetrics[],
  totalSessions: number,
  overshoot: number,
  now: Date,
): number {
  const dates = recent.map((m) => new Date(m.date));
  const last28 = dates.filter((d) => daysBetween(now, d) <= 28).length;

  const gaps = dates.slice(1).map((d, i) => daysBetween(d, dates[i]));
  const avgGap = gaps.length ? average(gaps) : 0;
  const variance = gaps.length ? average(gaps.map((g) => (g - avgGap) ** 2)) : 0;

  const last = recent[recent.length - 1];
  const isBest = last.best1RM >= Math.max(...recent.map((m) => m.best1RM));

  const w = MASTERY_WEIGHTS;
  const momentum =
    trend(recent.map((m) => m.best1RM)) * w.overload +
    trend(recent.map((m) => m.topReps)) * w.reps +
    trend(recent.map((m) => m.tonnage)) * w.tonnageTrend +
    clamp(last28 / (EXPECTED_WEEKLY_FREQUENCY[family] * 4), 0, 1) * w.frequency +
    (avgGap > 0 ? clamp(1 - Math.sqrt(variance) / avgGap, 0, 1) : 0) * w.consistency +
    (isBest && daysBetween(now, new Date(last.date)) <= 21 ? 1 : 0) * w.recentPR +
    clamp(totalSessions / EXPERIENCE_CAP_SESSIONS, 0, 1) * w.experience;

  return Math.round(100 * clamp(0.65 * overshoot + 0.35 * momentum, 0, 1));
}

interface RankResult {
  /** Meilleur niveau récent, continu (0..30). */
  rawTierPosition: number;
  /** Rang réellement affiché (0..29). */
  confirmedTierIndex: number;
  /** 0..100, affiché « Maîtrise : X % ». */
  masteryPercent: number;
  nextRankHint: string | null;
}

function hintFor(last: SessionMetrics, overshoot: number): string {
  if (overshoot >= 0.5) {
    return "1 à 2 performances similaires suffiront pour passer au rang suivant.";
  }
  return last.topWeight > 0
    ? `+2,5 kg ou +2 reps à ${last.topWeight} kg pour progresser.`
    : `+${Math.max(2, Math.round(last.topReps * 0.15))} répétitions pour progresser.`;
}

export function computeRankState(
  exerciseName: string,
  history: ReadonlyArray<SessionInput>,
  bodyweightKg: number,
  now: Date = new Date(),
): RankResult {
  const { family, rawTierPosition, confirmedTierIndex, sessions } = assessRank(
    exerciseName,
    history,
    bodyweightKg,
    now,
  );
  if (sessions.length === 0) {
    return {
      rawTierPosition,
      confirmedTierIndex,
      masteryPercent: 0,
      nextRankHint: "Enregistre ta première série pour démarrer.",
    };
  }
  const recent = sessions.slice(-RANK_CONFIG.consolidationWindowSessions);
  const overshoot = clamp(rawTierPosition - confirmedTierIndex, 0, 1);
  return {
    rawTierPosition,
    confirmedTierIndex,
    masteryPercent: computeMasteryPercent(family, recent, sessions.length, overshoot, now),
    nextRankHint:
      confirmedTierIndex < TOTAL_TIERS - 1 ? hintFor(recent[recent.length - 1], overshoot) : null,
  };
}
