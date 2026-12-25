import { identityKey } from "@/lib/fitness/recentExercises";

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
