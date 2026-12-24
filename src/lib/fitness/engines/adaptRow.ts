// Ligne `workouts` persistée → forme lue par `toSessionView()`.

import type { DisciplineId, WorkoutRecordDraft } from "./types";

export interface PersistedWorkoutRow {
  name: string;
  duration_minutes: number | null;
  notes: string | null;
  gym_location?: string | null;
  metadata?: unknown;
}

export function adaptWorkoutRow(
  row: PersistedWorkoutRow,
  discipline: DisciplineId,
): WorkoutRecordDraft {
  return {
    discipline,
    name: row.name,
    duration_minutes: row.duration_minutes ?? 0,
    notes: row.notes ?? undefined,
    gym_location: row.gym_location ?? undefined,
    metadata: (row.metadata as Record<string, unknown>) ?? {},
  };
}
