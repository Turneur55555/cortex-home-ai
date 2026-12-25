// Les Chroniques : lectures de l'historique déjà chargé (records, carrière, techniques oubliées,
// plateaux, familles musculaires). Rien n'est inventé : une donnée absente rend `null` ou une liste vide.

import { buildGroups, sessionMuscleActivation } from "./workoutGrouping";
import type { ExerciseLike } from "./workoutGrouping";
import { type MuscleId } from "./muscleMapping";

/** Forme minimale d'une séance consommée par ce module (sur-ensemble
 *  structurel de WorkoutRow — seuls ces champs sont lus). */
export type WorkoutLike = {
  id: string;
  date: string;
  name: string;
  created_at?: string | null;
  duration_minutes?: number | null;
  discipline?: string | null;
  exercises?: ExerciseLike[] | null;
  /** Estimation déjà produite par le moteur d'une discipline (Guided…) —
   *  transmise à `estimateSessionCalories`, jamais lue directement ici. */
  metadata?: unknown;
};

function isMuscu(w: WorkoutLike): boolean {
  return (w.discipline ?? "muscu") === "muscu";
}

/** Tri chronologique ascendant stable (date puis created_at). */
function sortAsc(workouts: WorkoutLike[]): WorkoutLike[] {
  return [...workouts].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return (a.created_at ?? "").localeCompare(b.created_at ?? "");
  });
}

// ─── Records tombés par séance ────────────────────────────────────────────────

export type SessionRecord = {
  key: string;
  name: string;
  weight: number;
  isNew: boolean;
  /** Charge battue ; `null` pour un exercice jamais vu. */
  previousWeight: number | null;
};

/** Un exercice jamais vu est « nouveau » ; une charge max strictement supérieure au passé, un record. */
export function computeRecordsBySession(
  muscuWorkouts: WorkoutLike[],
): Map<string, SessionRecord[]> {
  const best = new Map<string, number>();
  const bySession = new Map<string, SessionRecord[]>();
  for (const w of sortAsc(muscuWorkouts)) {
    const records: SessionRecord[] = [];
    for (const { key, name, maxWeight: weight } of buildGroups(w.exercises ?? [])) {
      const previousWeight = best.get(key) ?? null;
      if (weight == null || (previousWeight != null && weight <= previousWeight)) continue;
      best.set(key, weight);
      records.push({ key, name, weight, isNew: previousWeight == null, previousWeight });
    }
    bySession.set(w.id, records);
  }
  return bySession;
}

// ─── Totaux carrière ──────────────────────────────────────────────────────────

/** Compteurs animés du récap carrière : séances, tonnage, records battus. */
export function computeCareer(workouts: WorkoutLike[]): {
  sessions: number;
  tonnage: number;
  prCount: number;
} {
  const muscu = workouts.filter(isMuscu);
  const groups = muscu.flatMap((w) => buildGroups(w.exercises ?? []));
  return {
    sessions: workouts.length,
    tonnage: Math.round(groups.reduce((sum, g) => sum + g.volume, 0)),
    prCount: [...computeRecordsBySession(muscu).values()].flat().filter((r) => !r.isNew).length,
  };
}

// ─── Parcours d'un exercice ───────────────────────────────────────────────────

interface ExerciseTimeline {
  key: string;
  name: string;
  /** Une entrée par séance, de la plus ancienne à la plus récente. */
  sessions: Array<{ date: string; maxWeight: number }>;
}

/** Exercices de musculation et leurs séances ; `weightedOnly` écarte les séances sans charge. */
function exerciseTimelines(workouts: WorkoutLike[], weightedOnly: boolean): ExerciseTimeline[] {
  const byKey = new Map<string, ExerciseTimeline>();
  for (const w of sortAsc(workouts.filter(isMuscu))) {
    for (const { key, name, maxWeight } of buildGroups(w.exercises ?? [])) {
      if (weightedOnly && maxWeight == null) continue;
      const session = { date: w.date, maxWeight: maxWeight ?? 0 };
      const timeline = byKey.get(key);
      if (timeline) timeline.sessions.push(session);
      else byKey.set(key, { key, name, sessions: [session] });
    }
  }
  return [...byKey.values()];
}

const daysSince = (date: string, now: Date) =>
  (now.getTime() - new Date(`${date}T12:00:00`).getTime()) / 86_400_000;

/** Exercices construits sur la durée (au moins deux séances), les plus joués d'abord. */
export function computeLegends(workouts: WorkoutLike[], limit = 6) {
  return exerciseTimelines(workouts, true)
    .filter((t) => t.sessions.length >= 2)
    .map(({ key, name, sessions }) => {
      const first = sessions[0].maxWeight;
      const pr = Math.max(...sessions.map((s) => s.maxWeight));
      return {
        key,
        name,
        pr,
        /** Progression entre la première séance et le record (`null` si partie de zéro). */
        progressionPct: first > 0 ? Math.round(((pr - first) / first) * 100) : null,
        sessions: sessions.length,
      };
    })
    .sort(
      (a, b) =>
        b.sessions - a.sessions || (b.progressionPct ?? 0) - (a.progressionPct ?? 0) || b.pr - a.pr,
    )
    .slice(0, limit);
}

const FORGOTTEN_THRESHOLD_DAYS = 21;

/** Techniques oubliées : exercices adoptés (au moins deux séances) mais absents depuis trois semaines. */
export function computeForgotten(workouts: WorkoutLike[], now: Date = new Date(), limit = 5) {
  return exerciseTimelines(workouts, false)
    .filter((t) => t.sessions.length >= 2)
    .map(({ key, name, sessions }) => ({
      key,
      name,
      daysSince: Math.floor(daysSince(sessions[sessions.length - 1].date, now)),
    }))
    .filter((e) => e.daysSince >= FORGOTTEN_THRESHOLD_DAYS)
    .sort((a, b) => b.daysSince - a.daysSince)
    .slice(0, limit)
    .map((e) => ({
      ...e,
      /** Muscles qui perdent leur stimulation, selon le même tableau que le Scan des Titans. */
      impact: sessionMuscleActivation([
        { id: "probe", name: e.name, weight: 1, sets: null, reps: 1 },
      ]).map((a) => a.label),
    }));
}

const PLATEAU_MIN_STALLED_SESSIONS = 3;
/** Au-delà, l'exercice est abandonné : il relève des techniques oubliées. */
const PLATEAU_ACTIVE_WINDOW_DAYS = 45;

/** Potentiel caché : exercices encore joués, mais dont le record ne bouge plus. */
export function computePlateaus(workouts: WorkoutLike[], now: Date = new Date(), limit = 5) {
  return exerciseTimelines(workouts, true)
    .flatMap(({ key, name, sessions }) => {
      const pr = Math.max(...sessions.map((s) => s.maxWeight));
      const prIndex = sessions.findIndex((s) => s.maxWeight === pr);
      const stalledSessions = sessions.length - 1 - prIndex;
      const lastUsed = sessions[sessions.length - 1].date;
      if (
        stalledSessions < PLATEAU_MIN_STALLED_SESSIONS ||
        Math.floor(daysSince(lastUsed, now)) > PLATEAU_ACTIVE_WINDOW_DAYS
      ) {
        return [];
      }
      const weeksSinceImprovement = Math.max(
        1,
        Math.floor(daysSince(sessions[prIndex].date, now) / 7),
      );
      return { key, name, weeksSinceImprovement, stalledSessions, pr };
    })
    .sort((a, b) => b.weeksSinceImprovement - a.weeksSinceImprovement)
    .slice(0, limit);
}

// ─── Spécialisations ──────────────────────────────────────────────────────────

export type Specialization = {
  id: string;
  title: string;
  volume: number;
  sets: number;
};

// Catégories dérivées des 14 MuscleId du domaine — libellés "univers
// CORTEX", calcul purement volumétrique. Exporté : Les Légendes (module
// Chroniques) réutilise la même taxonomie pour filtrer les exercices
// contributeurs d'une famille (voir ChroniquesPage / FamilyDetailSheet).
export const SPECIALIZATION_GROUPS: Array<{ id: string; title: string; muscles: MuscleId[] }> = [
  { id: "dos", title: "Maître du Dos", muscles: ["dos", "trapeze", "lombaires"] },
  { id: "pecs", title: "Seigneur des Pectoraux", muscles: ["pectoraux"] },
  {
    id: "jambes",
    title: "Titan des Jambes",
    muscles: ["quadriceps", "ischio", "fessiers", "mollets"],
  },
  { id: "bras", title: "Forgeron des Bras", muscles: ["biceps", "triceps", "avant-bras"] },
  { id: "epaules", title: "Sentinelle des Épaules", muscles: ["epaules"] },
  { id: "tronc", title: "Bastion du Tronc", muscles: ["abdos", "obliques"] },
];

// ─── Les Légendes — rang par groupe musculaire (module Chroniques) ───────────
//
// Variante de computeSpecializations() qui ne filtre JAMAIS une famille : les
// 6 familles anatomiques sont une constante du domaine (pas une donnée
// inventée), donc toujours affichées — seule leur progression (volume/sets,
// à 0 si jamais entraînée) reflète les vraies séances. C'est la carte
// mère du module « Les Légendes » (un rang par groupe musculaire, toujours
// dérivé du même moteur de projection que le Profil — specRankFromVolume).

export function computeLegendFamilies(workouts: WorkoutLike[]): Specialization[] {
  const totals = new Map<MuscleId, { volume: number; sets: number }>();
  for (const w of workouts.filter(isMuscu)) {
    for (const a of sessionMuscleActivation(w.exercises ?? [])) {
      const entry = totals.get(a.id) ?? { volume: 0, sets: 0 };
      entry.volume += a.volume;
      entry.sets += a.sets;
      totals.set(a.id, entry);
    }
  }

  const cards = SPECIALIZATION_GROUPS.map((grp) => {
    let volume = 0;
    let sets = 0;
    for (const m of grp.muscles) {
      const t = totals.get(m);
      if (t) {
        volume += t.volume;
        sets += t.sets;
      }
    }
    return { id: grp.id, title: grp.title, volume: Math.round(volume), sets };
  });
  return cards.sort((a, b) => b.volume - a.volume);
}

// ─── LOT C3 — Projection sur l'échelle de rangs RPG existante ─────────────────
//
// Purement PRÉSENTATIONNELLE : projette un volume cumulé sur la MÊME échelle
// à 30 paliers (6 rangs × 5 niveaux : Mortel → Titan) que le profil
// principal. Ne recalcule AUCUN rang du moteur RPG (rank/engine.ts) — le
// résultat est destiné à être passé tel quel à `toRankState` (le builder
// d'affichage déjà utilisé par le Profil), pour habiller les spécialisations
// dans le même univers visuel. Échelle logarithmique : ~1 t = bas de Mortel,
// ~1 000 t cumulées ≈ Olympien I, Titan reste une aspiration lointaine.

export function projectVolumeToRankTier(volumeKg: number): {
  tierIndex: number;
  masteryPercent: number;
} {
  if (!(volumeKg > 0)) return { tierIndex: 0, masteryPercent: 0 };
  const BASE_LOG = 3; // 10^3 = 1 000 kg → bas du tier 0 (Mortel I)
  const STEP = 0.15; // 10^6 kg cumulés ≈ tier 20 (Olympien I)
  const raw = (Math.log10(volumeKg) - BASE_LOG) / STEP;
  const clamped = Math.max(0, Math.min(29, raw));
  const tierIndex = Math.floor(clamped);
  return {
    tierIndex,
    masteryPercent: tierIndex >= 29 ? 100 : Math.round((clamped - tierIndex) * 100),
  };
}
