// Pure domain logic for EAT (Exercise Activity Thermogenesis) — Phase 2B de
// la refonte Santé nutritionnelle. EAT ne représente QUE l'énergie dépensée
// pendant les activités sportives enregistrées (jamais le NEAT/TEF/TDEE).
// No React, no Supabase, no UI tokens.

import { moderateKcal, strengthKcal } from "./calories";
import { addDaysYMD } from "@/lib/dates";
import { performedSets, type ExerciseRowLike } from "./performedSets";

export type WorkoutForEAT = {
  date: string;
  /** Défaut "muscu" si absent — même convention que WorkoutCard.tsx. */
  discipline?: string | null;
  duration_minutes: number | null;
  exercises?: readonly ExerciseRowLike[] | null;
  /** Certaines disciplines (Guided) y stockent déjà une estimation calorique.
   *  Type large (`unknown`) car reflète la colonne Supabase `Json`. */
  metadata?: unknown;
};

const STRENGTH_DISCIPLINE = "muscu";

interface CalorieEstimate {
  kcal: number;
}

function readMetadataCalories(metadata: unknown): number | null {
  if (typeof metadata !== "object" || metadata === null) return null;
  const record = metadata as Record<string, unknown>;
  const raw = record.caloriesEstimate ?? record.calories_estimate;
  return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
}

/**
 * Les secondes des blocs de course, de cardio ou d'HYROX d'une ancienne séance mixte (`metadata.segments`),
 * quand leur durée a été notée. Une durée jamais notée ne s'invente pas.
 */
function readMetadataSegmentActiveSeconds(metadata: unknown): number {
  if (typeof metadata !== "object" || metadata === null) return 0;
  const segments = (metadata as Record<string, unknown>).segments;
  if (!Array.isArray(segments)) return 0;
  let seconds = 0;
  for (const seg of segments) {
    if (typeof seg !== "object" || seg === null) continue;
    const metrics = (seg as Record<string, unknown>).metrics;
    if (typeof metrics !== "object" || metrics === null) continue;
    const duration = (metrics as Record<string, unknown>).duration_s;
    if (typeof duration === "number" && Number.isFinite(duration) && duration > 0) {
      seconds += duration;
    }
  }
  return seconds;
}

/**
 * La dépense d'UNE séance, quelle que soit sa discipline : ce qu'a déjà estimé un cours guidé, sinon la formule
 * de `calories.ts`. `null` sans durée, ou quand rien n'a été fait : on ne calcule rien plutôt que d'inventer.
 */
export function estimateSessionCalories(
  workout: WorkoutForEAT,
  bodyWeightKg: number | null | undefined,
): CalorieEstimate | null {
  const duration = workout.duration_minutes ?? 0;
  if (!Number.isFinite(duration) || duration <= 0) return null;

  const fromMetadata = readMetadataCalories(workout.metadata);
  if (fromMetadata != null) return { kcal: fromMetadata };

  if ((workout.discipline ?? STRENGTH_DISCIPLINE) !== STRENGTH_DISCIPLINE) {
    return { kcal: Math.round(moderateKcal(duration, bodyWeightKg)) };
  }
  const blocks = readMetadataSegmentActiveSeconds(workout.metadata) / 60;
  const sets = (workout.exercises ?? []).flatMap(performedSets).length;
  const kcal = Math.round(
    strengthKcal(Math.max(0, duration - blocks), sets, bodyWeightKg) +
      moderateKcal(blocks, bodyWeightKg),
  );
  return kcal > 0 ? { kcal } : null;
}

/** Un mois : assez long pour lisser une semaine creuse, assez court pour suivre un vrai changement. */
const AVERAGE_DAYS = 28;

/**
 * Dépense sportive MOYENNE par jour, sur les 28 derniers jours. Le besoin calorique d'une journée
 * de repos ne tombe pas à zéro sport : compter la seule journée en cours faisait recommander
 * 1 600 kcal les jours de repos (25/12/2026).
 */
export function averageDailyEAT(
  workouts: ReadonlyArray<WorkoutForEAT> | undefined,
  bodyWeightKg: number | null | undefined,
  todayYMD: string,
): number {
  const from = addDaysYMD(todayYMD, -AVERAGE_DAYS);
  const total = (workouts ?? [])
    .filter((w) => w.date > from && w.date <= todayYMD)
    .reduce((sum, w) => sum + (estimateSessionCalories(w, bodyWeightKg)?.kcal ?? 0), 0);
  return Math.round(total / AVERAGE_DAYS);
}

interface DailyEAT {
  /** Somme des estimations valides du jour, kcal. 0 si aucune séance. */
  kcal: number;
}

/**
 * EAT (Exercise Activity Thermogenesis) du jour `dateYMD` — somme des
 * calories estimées des séances réellement enregistrées ce jour-là.
 * Aucune séance ⇒ { kcal: 0, sessionCount: 0 } : jamais d'activité inventée.
 * Paramétré par date (pas seulement "aujourd'hui") pour pouvoir alimenter
 * de futurs historiques/moyennes 7j/30j sans changer cette fonction.
 */
export function computeDailyEAT(
  workouts: ReadonlyArray<WorkoutForEAT> | undefined,
  bodyWeightKg: number | null | undefined,
  dateYMD: string,
): DailyEAT {
  const sessions = (workouts ?? []).filter((w) => w.date === dateYMD);
  let kcal = 0;
  for (const w of sessions) {
    const estimate = estimateSessionCalories(w, bodyWeightKg);
    if (estimate != null) kcal += estimate.kcal;
  }
  return { kcal: Math.round(kcal) };
}
