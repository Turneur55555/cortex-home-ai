// ============================================================
// Moteur de Rang par exercice — source UNIQUE : importé par l'app
// (`src/lib/fitness/rank/engine.ts`) et par l'Edge Function `verify-exercise-rank`,
// qui recalcule le Rang elle-même sans jamais croire une valeur du client.
//
// Domaine pur, sans aucun import hors de `_shared/` (runtime Deno). Pondérations,
// seuils et confirmations sont dans RANK_CONFIG, jamais dans l'algorithme.
// ============================================================

import { normalizeForMatch } from "./textNormalize.ts";

type RankKey = "mortel" | "guerrier" | "heros" | "colosse" | "olympien" | "titan";

export const RANK_KEYS: RankKey[] = ["mortel", "guerrier", "heros", "colosse", "olympien", "titan"];
export const LEVELS_PER_RANK = 5;

export type ExerciseFamily =
  | "squat_presse_jambes"
  | "deadlift_tirage_hanche"
  | "developpe_couche"
  | "developpe_militaire"
  | "tirage_traction_dos"
  | "isolation"
  | "poids_de_corps";

interface FamilyStandard {
  /** `ratio` : 1RM estimé / poids de corps. `reps` : répétitions strictes au poids du corps. */
  unit: "ratio" | "reps";
  /** Valeur marquant le DÉBUT de Guerrier, Héros, Colosse, Olympien, Titan. */
  boundaries: [number, number, number, number, number];
}

/**
 * Palier de confirmation : pour prétendre à un tier >= fromTierIndex, il faut plusieurs
 * performances qualifiantes ÉTALÉES DANS LE TEMPS, pas seulement un pic récent.
 */
interface ConfirmationGate {
  /** Tier (0..29) à partir duquel ce palier s'applique. */
  fromTierIndex: number;
  /** Nombre de séances qualifiantes (>= fromTierIndex) requises. */
  sessionsRequired: number;
  /** Écart minimum (jours) entre la première et la dernière séance qualifiante. */
  minSpanDays: number;
  /** Nombre minimum de séances enregistrées sur l'exercice, toutes confondues. */
  minExperienceSessions: number;
  /** Nombre de séances récentes parmi lesquelles chercher les qualifiantes. */
  lookbackSessions: number;
}

/** Du plus strict (Titan) au moins strict (Olympien). */
const CONFIRMATION_GATES: ConfirmationGate[] = [
  {
    fromTierIndex: 25,
    sessionsRequired: 5,
    minSpanDays: 60,
    minExperienceSessions: 15,
    lookbackSessions: 20,
  },
  {
    fromTierIndex: 20,
    sessionsRequired: 3,
    minSpanDays: 30,
    minExperienceSessions: 10,
    lookbackSessions: 15,
  },
];

const FAMILY_STANDARDS: Record<ExerciseFamily, FamilyStandard> = {
  squat_presse_jambes: { unit: "ratio", boundaries: [0.5, 0.9, 1.3, 1.7, 2.1] },
  deadlift_tirage_hanche: { unit: "ratio", boundaries: [0.6, 1.0, 1.4, 1.8, 2.3] },
  developpe_couche: { unit: "ratio", boundaries: [0.35, 0.6, 0.85, 1.1, 1.4] },
  developpe_militaire: { unit: "ratio", boundaries: [0.25, 0.4, 0.6, 0.8, 1.0] },
  tirage_traction_dos: { unit: "ratio", boundaries: [0.4, 0.6, 0.85, 1.1, 1.4] },
  isolation: { unit: "ratio", boundaries: [0.15, 0.3, 0.45, 0.6, 0.8] },
  poids_de_corps: { unit: "reps", boundaries: [3, 7, 12, 18, 25] },
};

export const RANK_CONFIG = {
  /** La force relative pilote la position ; volume et qualité des répétitions la déplacent un peu. */
  scoreWeights: { relativeStrength: 0.7, volume: 0.15, repQuality: 0.15 },
  gates: CONFIRMATION_GATES,
  /** Jamais plus d'un palier perdu, quelle que soit la durée d'inactivité. */
  inactivity: { rankDecayStartDays: 75, maxRankDropPerEvent: 1 },
  /** Nombre de séances récentes prises en compte pour le meilleur niveau. */
  consolidationWindowSessions: 8,
  familyStandards: FAMILY_STANDARDS,
};

const FAMILY_RULES: Array<{ pattern: RegExp; family: ExerciseFamily }> = [
  {
    pattern:
      /\bsquat\b|hack squat|front squat|goblet|presse.?(a|à).?cuisses|leg press|fentes?|lunge/,
    family: "squat_presse_jambes",
  },
  { pattern: /soulev(e|é) de terre|deadlift/, family: "deadlift_tirage_hanche" },
  {
    pattern: /d(e|é)velopp(e|é) couch(e|é)|bench press|pompes?|push.?up|chest press/,
    family: "developpe_couche",
  },
  {
    pattern:
      /d(e|é)velopp(e|é) militaire|overhead press|d(e|é)velopp(e|é) nuque|d(e|é)velopp(e|é) (e|é)paules?/,
    family: "developpe_militaire",
  },
  { pattern: /traction|pull ?up|chin ?up|\bdips?\b/, family: "poids_de_corps" },
  { pattern: /tirage|rowing|\brow\b/, family: "tirage_traction_dos" },
];

/** Famille d'un exercice d'après son nom ; à défaut, le barème le plus conservateur. */
export function classifyExerciseFamily(name: string): ExerciseFamily {
  const n = normalizeForMatch(name);
  return FAMILY_RULES.find((rule) => rule.pattern.test(n))?.family ?? "isolation";
}

/** 1RM estimé (Epley) : `poids × (1 + reps / 30)`, `poids` pour une répétition, `null` si invalide. */
export function estimate1RM(
  weight: number | null | undefined,
  reps: number | null | undefined,
): number | null {
  if (weight == null || reps == null) return null;
  if (!Number.isFinite(weight) || !Number.isFinite(reps)) return null;
  if (weight <= 0 || reps <= 0) return null;
  const oneRm = reps === 1 ? weight : weight * (1 + reps / 30);
  return Math.round(oneRm * 10) / 10;
}

export interface SessionSetInput {
  reps: number | null;
  weight: number | null;
}

export interface SessionInput {
  /** AAAA-MM-JJ */
  date: string;
  sets: SessionSetInput[];
}

export interface SessionMetrics {
  date: string;
  tonnage: number;
  topWeight: number;
  topReps: number;
  best1RM: number;
  setCount: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function daysBetween(a: Date, b: Date): number {
  return Math.abs(a.getTime() - b.getTime()) / MS_PER_DAY;
}

export function computeSessionMetrics(s: SessionInput): SessionMetrics {
  let tonnage = 0;
  let topWeight = 0;
  let topReps = 0;
  let best1RM = 0;
  let count = 0;
  for (const set of s.sets) {
    const reps = set.reps ?? 0;
    if (reps <= 0) continue;
    count += 1;
    const weight = set.weight ?? 0;
    const w = weight > 0 ? weight : 1; // poids du corps : tonnage = reps
    tonnage += reps * w;
    if (weight > topWeight) {
      topWeight = weight;
      topReps = reps;
    } else if (weight === topWeight && reps > topReps) {
      topReps = reps;
    }
    best1RM = Math.max(best1RM, estimate1RM(w, reps) ?? 0);
  }
  return { date: s.date, tonnage, topWeight, topReps, best1RM, setCount: count };
}

function ratioOrReps(
  standard: FamilyStandard,
  metrics: SessionMetrics,
  bodyweightKg: number,
): number {
  if (standard.unit === "reps") {
    // Poids ajouté converti en répétitions équivalentes (~1 rep / 5% du poids de corps).
    const bonusReps = bodyweightKg > 0 ? metrics.topWeight / (0.05 * bodyweightKg) : 0;
    return metrics.topReps + bonusReps;
  }
  if (bodyweightKg <= 0) return 0;
  return metrics.best1RM / bodyweightKg;
}

/** Position continue sur l'échelle des 30 paliers. */
function interpolateTierPosition(value: number, boundaries: FamilyStandard["boundaries"]): number {
  const extended = [0, ...boundaries, boundaries[4] + (boundaries[4] - boundaries[3])];
  for (let i = 0; i < 6; i++) {
    if (value <= extended[i + 1] || i === 5) {
      const span = extended[i + 1] - extended[i];
      const frac = span > 0 ? clamp((value - extended[i]) / span, 0, 1) : 0;
      return Math.min(29.999, i * 5 + frac * 5);
    }
  }
  return 0;
}

/** Niveau d'une séance (position brute 0..30). */
function sessionPosition(
  standard: FamilyStandard,
  metrics: SessionMetrics,
  bodyweightKg: number,
): number {
  const strengthPos = interpolateTierPosition(
    ratioOrReps(standard, metrics, bodyweightKg),
    standard.boundaries,
  );

  // Volume attendu proportionnel au nombre de séries réellement enregistrées : une séance d'une
  // seule série est neutre, le modificateur ne joue que si les suivantes s'écartent de la référence.
  const referenceLoad = metrics.topWeight > 0 ? metrics.topWeight : 1;
  const expectedTonnage = referenceLoad * metrics.topReps * Math.max(1, metrics.setCount);
  const volumeRatio = expectedTonnage > 0 ? clamp(metrics.tonnage / expectedTonnage, 0, 1.5) : 1;
  const volumeModifier = (volumeRatio - 1) * 2; // ~ -2..+1 palier

  const repQualityModifier = metrics.topReps >= 5 ? 0.3 : metrics.topReps <= 2 ? -0.3 : 0;

  const w = RANK_CONFIG.scoreWeights;
  const weightSum = w.relativeStrength + w.volume + w.repQuality;
  const modifierContribution =
    (w.volume * volumeModifier * 5 + w.repQuality * repQualityModifier * 5) / weightSum;

  return clamp(strengthPos + modifierContribution, 0, 30);
}

export interface RankAssessment {
  family: ExerciseFamily;
  /** Meilleur niveau récent, continu (0..30), avant confirmation. */
  rawTierPosition: number;
  /** Rang réellement affiché et récompensé (0..29). */
  confirmedTierIndex: number;
  /** Séances exploitables, de la plus ancienne à la plus récente. */
  sessions: SessionMetrics[];
}

/** Rang d'un exercice, entièrement recalculé depuis les séries brutes. */
export function assessRank(
  exerciseName: string,
  history: ReadonlyArray<SessionInput>,
  bodyweightKg: number,
  now: Date = new Date(),
): RankAssessment {
  const family = classifyExerciseFamily(exerciseName);
  const standard = RANK_CONFIG.familyStandards[family];
  const sessions = [...history]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map(computeSessionMetrics)
    .filter((m) => m.setCount > 0);
  if (sessions.length === 0) return { family, rawTierPosition: 0, confirmedTierIndex: 0, sessions };

  const position = (m: SessionMetrics) => sessionPosition(standard, m, bodyweightKg);
  const rawTierPosition = Math.max(
    ...sessions.slice(-RANK_CONFIG.consolidationWindowSessions).map(position),
  );
  let confirmedTierIndex = Math.floor(rawTierPosition);

  for (const gate of RANK_CONFIG.gates) {
    if (confirmedTierIndex < gate.fromTierIndex) continue;
    const qualifying = sessions
      .slice(-gate.lookbackSessions)
      .filter((m) => position(m) >= gate.fromTierIndex);
    const spanDays =
      qualifying.length >= 2
        ? daysBetween(
            new Date(qualifying[0].date),
            new Date(qualifying[qualifying.length - 1].date),
          )
        : 0;
    const confirmed =
      qualifying.length >= gate.sessionsRequired &&
      spanDays >= gate.minSpanDays &&
      sessions.length >= gate.minExperienceSessions;
    if (!confirmed) confirmedTierIndex = gate.fromTierIndex - 1;
  }

  const daysSinceLastSession = daysBetween(now, new Date(sessions[sessions.length - 1].date));
  if (daysSinceLastSession > RANK_CONFIG.inactivity.rankDecayStartDays) {
    confirmedTierIndex = Math.max(
      0,
      confirmedTierIndex - RANK_CONFIG.inactivity.maxRankDropPerEvent,
    );
  }

  return { family, rawTierPosition, confirmedTierIndex, sessions };
}
