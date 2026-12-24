// Repères affichés à l'ouverture de Sensei : dernières disciplines, record, récupération. Purement
// informatif — aucune réponse n'en est déduite.

import type { DisciplineId } from "./types";
import type { MuscleId } from "@/lib/fitness/muscleMapping";
import type { MuscleRecovery } from "@/lib/fitness/recovery";

export interface SenseiBriefing {
  /** Disciplines pratiquées récemment, les plus récentes en premier, dédupliquées (max 3). */
  recentDisciplines: DisciplineId[];
  /** Sur l'échantillon fourni (borné par useWorkouts()), pas un total exact. */
  totalSessions: number;
  weeklySessions: number;
  /** Musculation uniquement : seule discipline avec un record chiffré. */
  bestPR: { name: string; weight: number } | null;
  recovery: {
    readyCount: number;
    fatiguedCount: number;
    /** Libellés des muscles les plus fatigués (max 2), pour affichage direct. */
    mostFatigued: string[];
  };
}

interface BuildSenseiBriefingInput {
  /** Triés du plus récent au plus ancien (ordre natif de useWorkouts()). */
  workouts: Array<{ date: string; discipline?: string | null }>;
  bestPR: { name: string; weight: number } | null;
  recoveryMap: Map<MuscleId, MuscleRecovery>;
}

export function buildSenseiBriefing(input: BuildSenseiBriefingInput): SenseiBriefing {
  const recentDisciplines = [
    ...new Set(input.workouts.map((w) => (w.discipline as DisciplineId | null) ?? "muscu")),
  ].slice(0, 3);

  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - 7);
  const weeklySessions = input.workouts.filter((w) => new Date(w.date) >= weekStart).length;

  let readyCount = 0;
  let fatiguedCount = 0;
  const fatigued: Array<{ label: string; hoursRemaining: number }> = [];
  for (const recovery of input.recoveryMap.values()) {
    if (recovery.status === "ready") readyCount += 1;
    if (recovery.status === "fatigued" || recovery.status === "recovering") {
      fatiguedCount += 1;
      fatigued.push({ label: recovery.label, hoursRemaining: recovery.hoursRemaining ?? 0 });
    }
  }
  const mostFatigued = fatigued
    .sort((a, b) => b.hoursRemaining - a.hoursRemaining)
    .slice(0, 2)
    .map((f) => f.label);

  return {
    recentDisciplines,
    totalSessions: input.workouts.length,
    weeklySessions,
    bestPR: input.bestPR,
    recovery: { readyCount, fatiguedCount, mostFatigued },
  };
}
