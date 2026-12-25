import { useMemo } from "react";

type WorkoutLike = { date: string };

/** Séances nécessaires pour valider une semaine. */
const SESSIONS_PER_WEEK = 3;

/**
 * Nombre de semaines ISO (lundi → dimanche) consécutives validées, jusqu'à la semaine en cours —
 * ou la précédente si celle-ci n'est pas encore validée.
 */
export function useFitnessStreak(workouts: WorkoutLike[] | null | undefined): number {
  return useMemo(() => {
    const counts = new Map<string, number>();
    for (const w of workouts ?? []) {
      const key = isoWeekKey(new Date(w.date));
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const validated = (week: string) => (counts.get(week) ?? 0) >= SESSIONS_PER_WEEK;

    const thisWeek = isoWeekKey(new Date());
    let cursor = validated(thisWeek) ? thisWeek : prevWeekKey(thisWeek);
    let streak = 0;
    while (validated(cursor)) {
      streak += 1;
      cursor = prevWeekKey(cursor);
    }
    return streak;
  }, [workouts]);
}

function isoWeekKey(date: Date): string {
  // ISO week: thursday-anchored
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function prevWeekKey(key: string): string {
  const d = keyToDate(key);
  d.setUTCDate(d.getUTCDate() - 7);
  return isoWeekKey(d);
}

function keyToDate(key: string): Date {
  const [y, w] = key.split("-W").map(Number);
  // jeudi de la semaine ISO
  const simple = new Date(Date.UTC(y, 0, 1 + (w - 1) * 7));
  const day = simple.getUTCDay() || 7;
  simple.setUTCDate(simple.getUTCDate() + (4 - day));
  return simple;
}
