import { identityKey } from "@/lib/fitness/recentExercises";
import { computeRankState } from "@/lib/fitness/rank/engine";
import { toRankState } from "@/hooks/useExerciseProgression";
import type { RankState } from "@/lib/fitness/exerciseRanks";

type WorkoutWithExercises = {
  id: string;
  date: string;
  name: string;
  gym_location?: string | null;
  exercises?: Array<{
    id: string;
    name: string;
    weight: number | null;
    sets: number | null;
    reps: number | null;
    image_path?: string | null;
    /** Étape 4.6 : priorité d'identité (voir identityKey), additif. */
    exercise_reference_id?: string | null;
    /** Carte de séance V2 (2026-07-29) : séries détaillées déjà chargées par
     *  useWorkouts (`exercises(*, exercise_sets(...))`) — permet de calculer
     *  le rang RPG de chaque exercice en un seul passage client, sans
     *  requête supplémentaire par exercice (voir computeRanksByName). */
    exercise_sets?: Array<{
      reps: number | null;
      weight: number | null;
      completed?: boolean | null;
    }> | null;
  }> | null;
};

/** Records et historique de chaque exercice, par clé d'identité (`identityKey`). */
export interface ExerciseStats {
  nameByKey: Map<string, string>;
  prByName: Map<string, number>;
  prByGym: Map<string, Map<string, number>>;
  histByName: Map<string, Array<{ date: string; weight: number }>>;
  volByName: Map<string, Array<{ date: string; volume: number }>>;
}

const append = <T>(map: Map<string, T[]>, key: string, value: T) => {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
};

const keepMax = (map: Map<string, number>, key: string, value: number) =>
  map.set(key, Math.max(map.get(key) ?? value, value));

export function computePRs(workouts: WorkoutWithExercises[]): ExerciseStats {
  const stats: ExerciseStats = {
    nameByKey: new Map(),
    prByName: new Map(),
    prByGym: new Map(),
    histByName: new Map(),
    volByName: new Map(),
  };

  for (const w of workouts) {
    const sessionMax = new Map<string, number>();
    const sessionVol = new Map<string, number>();
    const gym = w.gym_location || "Salle inconnue";

    for (const ex of w.exercises ?? []) {
      if (!ex.name.trim()) continue;
      // Étape 4.6 : identité par exercise_reference_id en priorité (même
      // fonction que les hooks déjà migrés), filet par nom normalisé sinon.
      const key = identityKey(ex);
      if (!stats.nameByKey.has(key)) stats.nameByKey.set(key, ex.name.trim());
      const hasExplicitWeight = ex.weight != null;
      const reps = hasExplicitWeight ? ex.reps : (ex.sets ?? ex.reps);
      const weight = hasExplicitWeight ? ex.weight : ex.sets != null ? ex.reps : null;
      if (weight == null) continue;

      keepMax(sessionMax, key, weight);
      keepMax(stats.prByName, key, weight);
      sessionVol.set(key, (sessionVol.get(key) ?? 0) + (reps ?? 1) * weight);
      if (!stats.prByGym.has(gym)) stats.prByGym.set(gym, new Map());
      keepMax(stats.prByGym.get(gym)!, key, weight);
    }

    for (const [key, weight] of sessionMax) append(stats.histByName, key, { date: w.date, weight });
    for (const [key, volume] of sessionVol) append(stats.volByName, key, { date: w.date, volume });
  }

  for (const points of [...stats.histByName.values(), ...stats.volByName.values()]) {
    points.sort((a, b) => a.date.localeCompare(b.date));
  }
  return stats;
}

/** Noms des exercices faits au moins deux fois, du plus au moins fréquent. */
export function mostPracticedExercises(workouts: WorkoutWithExercises[], limit = 8): string[] {
  const byKey = new Map<string, { name: string; count: number }>();
  for (const ex of workouts.flatMap((w) => w.exercises ?? [])) {
    const name = ex.name.trim();
    if (!name) continue;
    const entry = byKey.get(identityKey(ex));
    if (entry) entry.count += 1;
    else byKey.set(identityKey(ex), { name, count: 1 });
  }
  return [...byKey.values()]
    .filter((e) => e.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((e) => e.name);
}

/**
 * Rang RPG de chaque exercice, calculé en un seul passage sur les séances
 * déjà chargées (`useWorkouts`, qui contient déjà `exercise_sets` imbriqués)
 * — aucune requête supplémentaire, contrairement à `RankAggregator` (une
 * sonde `useExerciseProgression` par exercice, coûteuse pour 20-30
 * exercices dans une carte de séance). Utilisé par ActiveExerciseCard pour
 * afficher le badge de rang directement sur la carte.
 */
export function computeRanksByName(
  workouts: WorkoutWithExercises[] | null | undefined,
  bodyweightKg: number,
): Map<string, RankState> {
  const sessionsByKey = new Map<
    string,
    Array<{
      workoutId: string;
      date: string;
      sets: Array<{ reps: number | null; weight: number | null }>;
    }>
  >();
  const nameByKey = new Map<string, string>();

  for (const w of workouts ?? []) {
    for (const ex of w.exercises ?? []) {
      if (!ex.name.trim()) continue;
      const sets = (ex.exercise_sets ?? [])
        .filter((s) => s.completed && s.reps != null && s.reps > 0)
        .map((s) => ({ reps: s.reps, weight: s.weight }));
      if (sets.length === 0) continue;

      const key = identityKey({ name: ex.name, exercise_reference_id: ex.exercise_reference_id });
      if (!nameByKey.has(key)) nameByKey.set(key, ex.name.trim());
      const list = sessionsByKey.get(key) ?? [];
      list.push({ workoutId: w.id, date: w.date, sets });
      sessionsByKey.set(key, list);
    }
  }

  const ranks = new Map<string, RankState>();
  for (const [key, sessions] of sessionsByKey) {
    const name = nameByKey.get(key) ?? key;
    const result = computeRankState(name, sessions, bodyweightKg);
    ranks.set(key, toRankState(result.confirmedTierIndex, result.masteryPercent));
  }
  return ranks;
}
