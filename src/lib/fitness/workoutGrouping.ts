// ============================================================
// Les exercices d'une séance de musculation, chacun avec ses séries — logique PURE (zéro React).
// Un exercice saisi en plusieurs lignes n'en fait qu'un (`identityKey`), et un exercice prévu mais
// pas fait n'y est pas (`performedSets.ts`).
// ============================================================

import { identityKey } from "./recentExercises";
import { exerciseToMuscles, MUSCLE_META, type MuscleId } from "./muscleMapping";
import { doneSetRows, performedSets, type PerformedSet, type SetRow } from "./performedSets";
import { heldSeconds } from "./timedSets";
import { groupBy } from "@/lib/groupBy";

export type SerieView = PerformedSet & {
  index: number;
  /** La ligne `exercises` d'où elle vient, et son rang dans cette ligne (à partir de 0). */
  sourceId: string;
  rank: number;
  /** La ligne `exercise_sets` ; `null` quand l'exercice est noté en résumé, sans séries. */
  setId: string | null;
};

export type ExerciseGroup = {
  key: string;
  name: string;
  imagePath: string | null;
  series: SerieView[];
  totalSeries: number;
  /** Hors séries au temps, qui ne se comptent pas en répétitions. */
  totalReps: number;
  maxWeight: number | null;
  volume: number;
  sourceIds: string[];
};

type DetailedSetRow = SetRow & { id: string };

/** Forme minimale d'une ligne `exercises` consommée par ce module — un
 *  sur-ensemble structurel (les lignes réelles portent plus de champs). */
export type ExerciseLike = {
  id: string;
  name: string;
  weight: number | null;
  sets: number | null;
  reps: number | null;
  image_path?: string | null;
  exercise_reference_id?: string | null;
  muscle_groups?: string[] | null;
  exercise_sets?: DetailedSetRow[] | null;
};

function expandToSeries(rows: ExerciseLike[]): SerieView[] {
  return rows
    .flatMap((row) => {
      const ids = doneSetRows(row).map(({ id }) => id);
      return performedSets(row).map((set, rank) => ({
        ...set,
        sourceId: row.id,
        rank,
        setId: ids[rank] ?? null,
      }));
    })
    .map((set, i) => ({ ...set, index: i + 1 }));
}

export function buildGroups(rows: ExerciseLike[]): ExerciseGroup[] {
  const groups: ExerciseGroup[] = [];
  const named = rows.filter((r) => r.name.trim());
  for (const [key, list] of groupBy(named, identityKey)) {
    const series = expandToSeries(list);
    if (series.length === 0) continue;
    let totalReps = 0;
    let volume = 0;
    let maxWeight: number | null = null;
    for (const s of series) {
      if (s.reps != null && heldSeconds(s) === null) totalReps += s.reps;
      if (s.weight != null) {
        maxWeight = maxWeight == null ? s.weight : Math.max(maxWeight, s.weight);
        volume += (s.reps ?? 0) * s.weight;
      }
    }
    groups.push({
      key,
      name: list[0].name,
      imagePath: list.find((r) => r.image_path)?.image_path ?? null,
      series,
      totalSeries: series.length,
      totalReps,
      maxWeight,
      volume,
      sourceIds: Array.from(new Set(list.map((r) => r.id))),
    });
  }
  return groups;
}

// ─── Sollicitation musculaire d'UNE séance ────────────────────────────────────

type MuscleActivation = {
  id: MuscleId;
  label: string;
  sets: number;
  volume: number;
  exercises: string[];
};

/**
 * Répartit l'effort d'une séance sur les muscles sollicités — même source
 * que le Scan des Titans (recovery.ts) : mapping regex `exerciseToMuscles`,
 * filet sur `muscle_groups` résolus par l'IA pour les exercices custom.
 * Purement descriptif : agrège séries et tonnage réels par muscle, n'invente
 * aucune donnée. Résultat trié par volume décroissant (muscle le plus
 * encaissé en tête).
 */
export function sessionMuscleActivation(rows: ExerciseLike[]): MuscleActivation[] {
  const acc = new Map<MuscleId, { sets: number; volume: number; exercises: Set<string> }>();
  const groups = buildGroups(rows);

  for (const g of groups) {
    const regexMuscles = exerciseToMuscles(g.name);
    const muscles: MuscleId[] =
      regexMuscles.length > 0
        ? regexMuscles
        : (rows.find((r) => r.name === g.name)?.muscle_groups ?? []).filter(
            (m): m is MuscleId => m in MUSCLE_META,
          );
    for (const m of muscles) {
      if (!acc.has(m)) acc.set(m, { sets: 0, volume: 0, exercises: new Set() });
      const entry = acc.get(m)!;
      entry.sets += g.totalSeries;
      entry.volume += g.volume;
      entry.exercises.add(g.name);
    }
  }

  return Array.from(acc.entries())
    .map(([id, v]) => ({
      id,
      label: MUSCLE_META[id].label,
      sets: v.sets,
      volume: Math.round(v.volume),
      exercises: Array.from(v.exercises),
    }))
    .sort((a, b) => b.volume - a.volume || b.sets - a.sets);
}
