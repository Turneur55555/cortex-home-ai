import { performedSets, type ExerciseRowLike } from "@/lib/fitness/performedSets";
import { identityKey } from "@/lib/fitness/recentExercises";

type WorkoutWithExercises = {
  id: string;
  date: string;
  name: string;
  gym_location?: string | null;
  exercises?: Array<
    ExerciseRowLike & {
      id: string;
      name: string;
      image_path?: string | null;
      /** Étape 4.6 : priorité d'identité (voir identityKey), additif. */
      exercise_reference_id?: string | null;
    }
  > | null;
};

/** Records de chaque exercice, par clé d'identité (`identityKey`). */
export interface ExerciseStats {
  nameByKey: Map<string, string>;
  prByName: Map<string, number>;
  prByGym: Map<string, Map<string, number>>;
}

const keepMax = (map: Map<string, number>, key: string, value: number) =>
  map.set(key, Math.max(map.get(key) ?? value, value));

export function computePRs(workouts: WorkoutWithExercises[]): ExerciseStats {
  const stats: ExerciseStats = {
    nameByKey: new Map(),
    prByName: new Map(),
    prByGym: new Map(),
  };

  for (const w of workouts) {
    const gym = w.gym_location || "Salle inconnue";

    for (const ex of w.exercises ?? []) {
      if (!ex.name.trim()) continue;
      // Étape 4.6 : identité par exercise_reference_id en priorité (même
      // fonction que les hooks déjà migrés), filet par nom normalisé sinon.
      const key = identityKey(ex);
      if (!stats.nameByKey.has(key)) stats.nameByKey.set(key, ex.name.trim());
      // Au poids du corps, il n'y a pas de charge à battre.
      const weight = Math.max(0, ...performedSets(ex).map((set) => set.weight ?? 0));
      if (weight === 0) continue;
      keepMax(stats.prByName, key, weight);
      if (!stats.prByGym.has(gym)) stats.prByGym.set(gym, new Map());
      keepMax(stats.prByGym.get(gym)!, key, weight);
    }
  }
  return stats;
}
