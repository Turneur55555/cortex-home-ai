// ============================================================
// Les cours encadrés de la semaine, dans « Ton rythme » sur l'Accueil. PUR.
//
// Deux cours par semaine (la cible de Nathan, 05/11/2026), comptés sur les cours terminés de la
// semaine en cours (lundi → dimanche, dates locales).
// ============================================================

import { courseOfMetadata } from "./courses";
import { weekDates } from "./weeklyPlan";

/** Cours visés par semaine. */
export const COURSES_PER_WEEK = 2;

interface CourseWeekWorkout {
  date: string;
  status: string;
  metadata?: unknown;
}

export interface CourseWeek {
  doneCount: number;
  /** Le nom du cours fait, par date (yyyy-MM-dd). */
  byDate: ReadonlyMap<string, string>;
}

export function courseWeek(workouts: readonly CourseWeekWorkout[], today: string): CourseWeek {
  const days = new Set(weekDates(today));
  const byDate = new Map<string, string>();
  let doneCount = 0;
  for (const workout of workouts) {
    if (workout.status !== "completed" || !days.has(workout.date)) continue;
    const course = courseOfMetadata(workout.metadata);
    if (!course) continue;
    doneCount += 1;
    byDate.set(workout.date, course.name);
  }
  return { doneCount, byDate };
}
