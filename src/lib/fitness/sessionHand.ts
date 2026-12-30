/**
 * « TA MAIN », EN PUR : une carte par séance sauvegardée, et les muscles qu'elle allume.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro couleur). La main, ce sont les séances déjà faites, ou
 * programmées dans la semaine, et les cours ; le reste n'a jamais été joué.
 */

import { MUSCLE_FAMILIES } from "./chronicles";
import { COURSES_PER_WEEK, type CourseWeek } from "./courseWeek";
import { courseOfTemplate } from "./courses";
import { normalize } from "./exerciseCatalog";
import { exerciseToMuscles, type MuscleId } from "./muscleMapping";
import { STRENGTH_FLOOR_DATE } from "./rpg/strengthGroups";
import { plausibleDurationMinutes } from "./sessionDuration";
import { DAY_NAMES, type PlanDay, type WeekDayView } from "./weeklyPlan";

/** De 0 (au repos) à 4 (le muscle de la séance). */
export type MuscleHeat = ReadonlyMap<MuscleId, number>;
export interface BodyShot {
  heat: MuscleHeat;
  view: "anterior" | "posterior";
  crop: "upper" | "lower";
}

interface ExerciseLoad {
  name: string;
  sets: number;
}

const BACK = new Set<MuscleId>(["dos", "trapeze", "lombaires", "ischio", "fessiers"]);
const FRONT = new Set<MuscleId>(["pectoraux", "quadriceps", "abdos", "obliques", "biceps"]);
const LEGS = new Set<MuscleId>(["quadriceps", "ischio", "fessiers", "mollets"]);
/** Un muscle qui aide compte pour un tiers d'une série. */
const HELPER_SHARE = 1 / 3;

const loadOf = (loads: ReadonlyMap<MuscleId, number>, muscles: ReadonlySet<MuscleId>) =>
  [...loads].reduce((sum, [muscle, load]) => sum + (muscles.has(muscle) ? load : 0), 0);

function shoot(loads: ReadonlyMap<MuscleId, number>): BodyShot {
  const top = Math.max(0, ...loads.values());
  const heat = new Map<MuscleId, number>();
  for (const [muscle, load] of loads) {
    const share = load / top;
    heat.set(muscle, share >= 0.6 ? 4 : share >= 0.25 ? 2 : 1);
  }
  const total = [...loads.values()].reduce((sum, load) => sum + load, 0);
  return {
    heat,
    view: loadOf(loads, BACK) > loadOf(loads, FRONT) ? "posterior" : "anterior",
    crop: loadOf(loads, LEGS) > total / 2 ? "lower" : "upper",
  };
}

/** Ce que chaque muscle encaisse, en séries. */
export function muscleLoads(exercises: readonly ExerciseLoad[]): Map<MuscleId, number> {
  const loads = new Map<MuscleId, number>();
  const add = (muscle: MuscleId, load: number) =>
    loads.set(muscle, (loads.get(muscle) ?? 0) + load);
  for (const { name, sets } of exercises) {
    const [main, ...helpers] = exerciseToMuscles(name);
    if (main) add(main, Math.max(1, sets));
    for (const helper of helpers) add(helper, Math.max(1, sets) * HELPER_SHARE);
  }
  return loads;
}

/** Le corps d'une liste d'exercices. */
export const bodyOfExercises = (exercises: readonly ExerciseLoad[]) =>
  shoot(muscleLoads(exercises));

const bodyOfMuscles = (muscles: readonly MuscleId[]) =>
  shoot(new Map(muscles.map((muscle) => [muscle, 1])));

interface HandTemplate {
  id: string;
  name: string;
  course_key: string | null;
  exercises: readonly { name: string; default_sets: number | null }[];
}
interface HandWorkout {
  name: string;
  date: string;
  status: string;
  duration_minutes: number | null;
}

/** Le corps d'une séance sauvegardée. Celui d'un cours montre ses zones, jambes comprises. */
export function bodyOfTemplate(template: HandTemplate): BodyShot {
  const course = courseOfTemplate(template);
  if (course) return bodyOfMuscles(course.zones);
  return bodyOfExercises(
    template.exercises.map(({ name, default_sets }) => ({ name, sets: default_sets ?? 1 })),
  );
}

/** Ce qu'un jour du plan allume ; `null` : rien à dessiner (libre, repos, séance supprimée). */
export function bodyOfPlanDay(
  plan: PlanDay | null,
  templates: readonly HandTemplate[],
): BodyShot | null {
  if (plan?.kind === "muscles") {
    const groups: readonly string[] = plan.groups;
    return bodyOfMuscles(
      MUSCLE_FAMILIES.filter(({ id }) => groups.includes(id)).flatMap(({ muscles }) => muscles),
    );
  }
  const template =
    plan?.kind === "template" ? templates.find(({ id }) => id === plan.templateId) : undefined;
  return template ? bodyOfTemplate(template) : null;
}

export interface HandCard<T extends HandTemplate = HandTemplate> {
  template: T;
  isCourse: boolean;
  /** Le nombre en haut à gauche : les séries, ou la durée d'un cours. */
  figure: { value: number; unit: string } | null;
  /** Sous le nom : la durée habituelle, ou les cours de la semaine. */
  detail: string | null;
  /** « demain », « jeudi », « faite ». */
  when: string | null;
  /** La prochaine à faire. */
  isNext: boolean;
  body: BodyShot;
}

const USUAL_SESSIONS = 9;

/** La durée habituelle d'une séance, d'après les dernières fois (la plus récente d'abord). */
export function usualMinutes(done: readonly { duration_minutes?: number | null }[]): number | null {
  const minutes = done
    .map(({ duration_minutes }) => plausibleDurationMinutes(duration_minutes))
    .filter((value): value is number => value !== null)
    .slice(0, USUAL_SESSIONS)
    .sort((a, b) => a - b);
  if (minutes.length === 0) return null;
  const middle = minutes[Math.floor(minutes.length / 2)];
  // Une habitude, pas un chronomètre.
  return Math.max(5, Math.round(middle / 5) * 5);
}

export function buildHand<T extends HandTemplate>({
  templates,
  workouts,
  week,
  today,
  courses,
}: {
  templates: readonly T[];
  workouts: readonly HandWorkout[];
  week: readonly WeekDayView[];
  today: string;
  courses: CourseWeek;
}): { hand: HandCard<T>[]; neverPlayed: HandCard<T>[] } {
  const completed = workouts
    .filter(({ status, date }) => status === "completed" && date >= STRENGTH_FLOOR_DATE)
    .sort((a, b) => b.date.localeCompare(a.date));
  const [firstDay] = week;
  const todayIndex = week.findIndex(({ date }) => date === today);

  const cards = templates.map((template) => {
    const course = courseOfTemplate(template);
    const done = completed.filter(({ name }) => normalize(name) === normalize(template.name));
    const planned = week.filter(
      ({ plan }) => plan?.kind === "template" && plan.templateId === template.id,
    );
    const next = planned.find(({ date, state }) => date >= today && state !== "done");
    const inDays = next ? week.indexOf(next) - todayIndex : null;
    const doneThisWeek = course
      ? courses.doneCount >= COURSES_PER_WEEK || courses.byDate.has(today)
      : done.some(({ date }) => date >= firstDay.date);
    const sets = template.exercises.reduce((sum, { default_sets }) => sum + (default_sets ?? 0), 0);
    const minutes = usualMinutes(done);
    return {
      template,
      isCourse: course !== null,
      figure: course
        ? { value: course.durationMinutes, unit: "min" }
        : sets > 0
          ? { value: sets, unit: sets > 1 ? "séries" : "série" }
          : null,
      detail: course
        ? `${courses.doneCount} sur ${COURSES_PER_WEEK} cette semaine`
        : minutes === null
          ? null
          : `${minutes} min`,
      when:
        next && inDays !== null
          ? inDays === 0
            ? "aujourd'hui"
            : inDays === 1
              ? "demain"
              : DAY_NAMES[next.dayOfWeek].toLowerCase()
          : doneThisWeek
            ? "faite"
            : null,
      isNext: false,
      body: bodyOfTemplate(template),
      // Les prochaines d'abord, dans l'ordre des jours ; puis les plus récentes ; les cours à la fin.
      inDays,
      lastDone: done[0]?.date ?? "",
      isInHand: course !== null || done.length > 0 || planned.length > 0,
    };
  });

  const hand = cards
    .filter(({ isInHand }) => isInHand)
    .sort(
      (a, b) =>
        (a.inDays ?? 9) - (b.inDays ?? 9) ||
        Number(a.isCourse) - Number(b.isCourse) ||
        b.lastDone.localeCompare(a.lastDone) ||
        a.template.name.localeCompare(b.template.name, "fr"),
    );
  if (hand[0] && hand[0].inDays !== null) hand[0].isNext = true;
  return {
    hand,
    neverPlayed: cards
      .filter(({ isInHand }) => !isInHand)
      .sort((a, b) => a.template.name.localeCompare(b.template.name, "fr", { numeric: true })),
  };
}
