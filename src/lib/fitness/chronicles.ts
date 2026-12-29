// Les Chroniques : lectures de l'historique déjà chargé (records, carrière, techniques oubliées,
// plateaux, familles musculaires). Rien n'est inventé : une donnée absente rend `null` ou une liste vide.

import { buildGroups, sessionMuscleActivation } from "./workoutGrouping";
import type { ExerciseLike } from "./workoutGrouping";
import { exerciseToMuscles, type MuscleId } from "./muscleMapping";
import { workoutTonnage } from "./strength";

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

// ─── Familles musculaires ─────────────────────────────────────────────────────

/** Le travail d'une famille musculaire : tonnes soulevées et séries faites. */
export type FamilyWork = {
  id: MuscleFamilyId;
  name: string;
  volume: number;
  sets: number;
};

export type MuscleFamilyId = "dos" | "pecs" | "epaules" | "bras" | "jambes" | "tronc";

/** Les six familles, toujours dans cet ordre à l'écran : d'une semaine à l'autre, chacune garde sa
 *  place. Leurs identifiants sont ceux du plan de la semaine (`weeklyPlan.ts`). */
export const MUSCLE_FAMILIES: ReadonlyArray<{
  id: MuscleFamilyId;
  name: string;
  muscles: readonly MuscleId[];
}> = [
  { id: "dos", name: "Dos", muscles: ["dos", "trapeze", "lombaires"] },
  { id: "pecs", name: "Pecs", muscles: ["pectoraux"] },
  { id: "epaules", name: "Épaules", muscles: ["epaules"] },
  { id: "bras", name: "Bras", muscles: ["biceps", "triceps", "avant-bras"] },
  { id: "jambes", name: "Jambes", muscles: ["quadriceps", "ischio", "fessiers", "mollets"] },
  { id: "tronc", name: "Abdos", muscles: ["abdos", "obliques"] },
];

/**
 * LA famille d'un exercice : celle de son muscle principal, le premier de `exerciseToMuscles`. Une
 * série ne compte qu'une fois. Compter chaque muscle travaillé donnait 1 118 t pour 532 t soulevées,
 * un curl comptant deux fois dans « Bras » (26/12/2026).
 */
export function familyOfExercise(
  name: string,
  muscleGroups?: readonly string[] | null,
): MuscleFamilyId | undefined {
  const [main = muscleGroups?.[0]] = exerciseToMuscles(name) as string[];
  return MUSCLE_FAMILIES.find((f) => (f.muscles as readonly string[]).includes(main ?? ""))?.id;
}

/** Le travail de chaque famille, dans l'ordre de `MUSCLE_FAMILIES` : jamais une famille masquée, son
 *  zéro est une information. */
export function computeFamilyWork(workouts: readonly WorkoutLike[]): FamilyWork[] {
  const totals = new Map<MuscleFamilyId, { volume: number; sets: number }>();
  for (const w of workouts.filter(isMuscu)) {
    for (const row of w.exercises ?? []) {
      const family = familyOfExercise(row.name, row.muscle_groups);
      if (!family) continue;
      const entry = totals.get(family) ?? { volume: 0, sets: 0 };
      // Le même calcul que Progrès : les deux écrans annoncent le même total.
      entry.volume += workoutTonnage([row]);
      const detailed = (row.exercise_sets ?? []).filter((set) => set.completed !== false).length;
      entry.sets += row.exercise_sets?.length ? detailed : Math.max(1, row.sets ?? 1);
      totals.set(family, entry);
    }
  }
  return MUSCLE_FAMILIES.map(({ id, name }) => {
    const { volume, sets } = totals.get(id) ?? { volume: 0, sets: 0 };
    return { id, name, volume: Math.round(volume), sets };
  });
}
