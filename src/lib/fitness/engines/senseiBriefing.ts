// Repères affichés à l'ouverture de Sensei : séances de la semaine, record, récupération. Purement
// informatif — aucune réponse n'en est déduite.

import type { MuscleId } from "@/lib/fitness/muscleMapping";
import type { MuscleRecovery } from "@/lib/fitness/recovery";

export interface SenseiBriefing {
  weeklySessions: number;
  bestPR: { name: string; weight: number } | null;
  recovery: {
    readyCount: number;
    fatiguedCount: number;
    /** Libellés des muscles les plus fatigués (max 2), pour affichage direct. */
    mostFatigued: string[];
  };
}

interface BuildSenseiBriefingInput {
  workouts: Array<{ date: string }>;
  bestPR: { name: string; weight: number } | null;
  recoveryMap: Map<MuscleId, MuscleRecovery>;
}

export function buildSenseiBriefing(input: BuildSenseiBriefingInput): SenseiBriefing {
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
    weeklySessions,
    bestPR: input.bestPR,
    recovery: { readyCount, fatiguedCount, mostFatigued },
  };
}
