// ============================================================
// « Tes cours » sur l'Accueil — les créneaux de cours de la semaine. PUR.
//
// Variante B choisie par Nathan (05/11/2026), « sans les muscles, en plus
// fin » : sous « Ton rythme », deux créneaux par semaine (sa cible), remplis par les cours terminés de
// la semaine en cours (lundi → dimanche, dates locales).
// ============================================================

import { courseOfMetadata } from "./courses";
import { DAY_NAMES, isoDayOf, weekDates } from "./weeklyPlan";

/** Créneaux montrés par semaine. */
export const COURSE_SLOTS_PER_WEEK = 2;

interface CourseWeekWorkout {
  id: string;
  date: string;
  status: string;
  metadata?: unknown;
  created_at?: string | null;
}

export type CourseWeekSlot =
  | {
      kind: "done";
      workoutId: string;
      courseName: string;
      /** « Mer. » */
      dayShort: string;
    }
  | { kind: "open" };

interface CourseWeek {
  slots: CourseWeekSlot[];
  doneCount: number;
}

export function courseWeek(workouts: readonly CourseWeekWorkout[], today: string): CourseWeek {
  const days = new Set(weekDates(today));
  const done = workouts
    .filter((w) => w.status === "completed" && days.has(w.date))
    .map((w) => ({ w, course: courseOfMetadata(w.metadata) }))
    .filter((x): x is { w: CourseWeekWorkout; course: NonNullable<typeof x.course> } => !!x.course)
    .sort(
      (a, b) =>
        a.w.date.localeCompare(b.w.date) ||
        (a.w.created_at ?? "").localeCompare(b.w.created_at ?? ""),
    );

  const slots: CourseWeekSlot[] = done.map(({ w, course }) => ({
    kind: "done",
    workoutId: w.id,
    courseName: course.name,
    dayShort: `${DAY_NAMES[isoDayOf(w.date)].slice(0, 3)}.`,
  }));
  while (slots.length < COURSE_SLOTS_PER_WEEK) slots.push({ kind: "open" });
  return { slots, doneCount: done.length };
}
