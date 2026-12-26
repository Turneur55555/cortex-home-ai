/**
 * LE PILOTE — UN JOUR DE LA SEMAINE, UN ÉCRAN, UN BOUTON : LA RÈGLE, EN PUR.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro IndexedDB, zéro couleur).
 *
 * Avant une séance, une seule question : qu'est-ce que je fais ? L'écran montre le jour choisi,
 * exercice par exercice, et le geste qui va avec. Tout ce qu'un jour peut être (prévu, fait,
 * manqué, repos, cours, vide) se tranche ici ; `components/fitness/pilot/PilotDay.tsx` affiche.
 *
 * Les séries montrées sont `planned_sets` (`startingSets.ts`) : exactement celles que
 * « Commencer » prépare, et que « Déjà faite ? » propose de confirmer.
 */

import { addDaysYMD } from "@/lib/dates";
import { courseOfTemplate } from "@/lib/fitness/courses";
import {
  defaultDoneSessionDuration,
  type DoneSessionTarget,
  type PerformedSet,
  type SourceWorkout,
} from "@/lib/fitness/doneSession";
import { plausibleDurationMinutes } from "@/lib/fitness/sessionDuration";
import { sessionMarks, type SessionMark } from "@/lib/fitness/sessionMarks";
import { indexExerciseHistory, pastPerformances } from "@/lib/fitness/startingSets";
import { daysBetweenYMD, nextTrainingAfter } from "@/lib/fitness/todayCard";
import {
  DAY_NAMES,
  isoDayOf,
  planDayLabel,
  type PlanDay,
  type WeekDayView,
} from "@/lib/fitness/weeklyPlan";
import { describeMinutes } from "@/lib/fitness/weeklyReport";

/** Un modèle (`WorkoutTemplateRow` s'y range tel quel). */
export interface PilotTemplate {
  id: string;
  name: string;
  course_key: string | null;
  exercises: {
    id: string;
    name: string;
    position: number;
    exercise_reference_id?: string | null;
    planned_sets: PerformedSet[];
  }[];
  segments: { id: string; label: string; position: number }[];
}

/** Une ligne de l'écran. `sets` est vide pour un bloc (course, HYROX…) : il n'a pas de séries. */
export interface PilotDayRow {
  key: string;
  name: string;
  sets: readonly PerformedSet[];
}

/** Ce que fait un bouton, décidé ICI, exécuté par le composant. */
export type PilotDayAction =
  | { type: "start"; templateId: string }
  | { type: "log-done"; target: DoneSessionTarget }
  | { type: "log-course"; templateId: string }
  | { type: "review"; workoutId: string }
  | { type: "choose" }
  | { type: "plan" };

interface PilotDayButton {
  label: string;
  action: PilotDayAction;
}

interface PilotDayView {
  title: string;
  detail: string;
  /** Au-dessus des lignes quand elles sont celles d'un AUTRE jour (« Lundi, Dos + Avant-bras »). */
  preview: string | null;
  rows: PilotDayRow[];
  /** Les marques à battre de la séance à venir (`sessionMarks.ts`), trois au plus. */
  marks: SessionMark[];
  primary: PilotDayButton | null;
  secondary: PilotDayButton | null;
  /** Vrai seulement quand la séance est pour aujourd'hui : un repos n'appelle pas à s'entraîner. */
  isDue: boolean;
}

const EMPTY: PilotDayView = {
  title: "",
  detail: "",
  preview: null,
  rows: [],
  marks: [],
  primary: null,
  secondary: null,
  isDue: false,
};

const CHOOSE: PilotDayButton = { label: "Choisir une séance", action: { type: "choose" } };

const plural = (count: number, one: string) => `${count} ${one}${count > 1 ? "s" : ""}`;
const countSets = (rows: readonly PilotDayRow[]) =>
  rows.reduce((total, row) => total + row.sets.length, 0);

/** « hier », « jeudi dernier », « le 14 décembre ». */
function pastDay(date: string, today: string): string {
  const days = daysBetweenYMD(date, today);
  if (days <= 0) return "aujourd'hui";
  if (days === 1) return "hier";
  if (days < 7) return `${DAY_NAMES[isoDayOf(date)].toLocaleLowerCase("fr-FR")} dernier`;
  const label = new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
  });
  return `le ${label}`;
}

function templateRows(template: PilotTemplate): PilotDayRow[] {
  const { exercises, segments } = template;
  // Exercices et blocs partagent les mêmes positions : l'ordre réel de la séance.
  return [
    ...exercises.map((e) => ({ at: e.position, key: e.id, name: e.name, sets: e.planned_sets })),
    ...segments.map((s) => ({ at: s.position, key: s.id, name: s.label, sets: [] })),
  ]
    .sort((a, b) => a.at - b.at)
    .map(({ key, name, sets }) => ({ key, name, sets }));
}

function templateMarks(template: PilotTemplate, workouts: readonly SourceWorkout[]): SessionMark[] {
  const exercises = [...template.exercises].sort((a, b) => a.position - b.position);
  return sessionMarks(
    exercises.map((e) => ({
      key: e.id,
      name: e.name,
      exerciseReferenceId: e.exercise_reference_id,
      sets: e.planned_sets,
    })),
    indexExerciseHistory(workouts),
  );
}

/** « 22 séries, environ 1 h comme jeudi dernier » — la durée seulement si elle a été vécue. */
function describeLoad(
  rows: readonly PilotDayRow[],
  name: string,
  workouts: readonly SourceWorkout[],
  today: string,
): string {
  const sets = countSets(rows);
  const blocks = rows.filter((row) => row.sets.length === 0).length;
  const parts = [
    ...(sets > 0 ? [plural(sets, "série")] : []),
    ...(blocks > 0 ? [plural(blocks, "bloc")] : []),
  ];
  const duration = defaultDoneSessionDuration(workouts, name, addDaysYMD(today, 1));
  if (duration?.from.kind === "same-name") {
    const when = pastDay(duration.from.date, today);
    parts.push(`environ ${describeMinutes(duration.minutes)} comme ${when}`);
  }
  return parts.join(", ");
}

/** Les exercices d'une séance faite, une ligne chacun, même saisis en deux fois. */
function performedRows(workout: SourceWorkout, workouts: readonly SourceWorkout[]): PilotDayRow[] {
  // L'historique entier dit si une série sans charge est au poids du corps ou pas notée.
  const history = indexExerciseHistory(workouts);
  const rows = new Map<string, PilotDayRow>();
  const exercises = [...(workout.exercises ?? [])].sort(
    (a, b) => (a.position ?? 0) - (b.position ?? 0),
  );
  for (const { name, exercise_reference_id } of exercises) {
    if (!name?.trim()) continue;
    const past = pastPerformances(history, { name, exercise_reference_id });
    const performance = past.find((p) => p.workoutId === workout.id);
    const key = exercise_reference_id ?? name.trim();
    if (performance) rows.set(key, { key, name: name.trim(), sets: performance.sets });
  }
  return [...rows.values()];
}

/** Le jour a été fait : ce qui l'a été, et le chemin pour le relire. */
function doneDay(done: readonly SourceWorkout[], workouts: readonly SourceWorkout[]): PilotDayView {
  const [workout] = [...done].sort((a, b) =>
    (b.created_at ?? "").localeCompare(a.created_at ?? ""),
  );
  const rows = performedRows(workout, workouts);
  const sets = countSets(rows);
  const minutes = plausibleDurationMinutes(workout.duration_minutes);
  const facts = [
    "Faite",
    ...(sets > 0 ? [plural(sets, "série")] : []),
    // Une saisie express s'enregistre en « 1 min » : ce n'est pas la durée d'un entraînement.
    ...(minutes !== null && minutes >= 10 ? [describeMinutes(minutes)] : []),
    ...(done.length > 1 ? [`${done.length} séances ce jour-là`] : []),
  ];
  return {
    ...EMPTY,
    title: workout.name.trim() || "Sans nom",
    detail: facts.join(", "),
    rows,
    primary: { label: "Revoir", action: { type: "review", workoutId: workout.id } },
  };
}

/** Une séance est prévue ce jour-là, et n'a pas été faite. */
function trainingDay(
  day: WeekDayView,
  plan: Exclude<PlanDay, { kind: "rest" }>,
  template: PilotTemplate | null,
  workouts: readonly SourceWorkout[],
  today: string,
): PilotDayView {
  if (plan.kind === "muscles") {
    return {
      ...EMPTY,
      title: planDayLabel(plan),
      detail: "Pas encore de séance pour ces muscles",
      primary: CHOOSE,
      isDue: day.isToday,
    };
  }
  if (!template) {
    return {
      ...EMPTY,
      title: planDayLabel(plan),
      detail: "Celle prévue ce jour-là n'existe plus",
      primary: CHOOSE,
      isDue: day.isToday,
    };
  }
  const course = courseOfTemplate(template);
  if (course) {
    return {
      ...EMPTY,
      title: template.name,
      detail: `Cours de ${describeMinutes(course.durationMinutes)}`,
      // Un cours s'enregistre à la date du jour : pas de bouton pour un autre jour.
      primary: day.isToday
        ? { label: "J'y étais", action: { type: "log-course", templateId: template.id } }
        : null,
      isDue: day.isToday,
    };
  }
  const rows = templateRows(template);
  if (rows.length === 0) {
    return {
      ...EMPTY,
      title: template.name,
      detail: "Aucun exercice dans cette séance",
      primary: CHOOSE,
      isDue: day.isToday,
    };
  }
  const isPast = day.date < today;
  return {
    ...EMPTY,
    title: template.name,
    detail: describeLoad(rows, template.name, workouts, today),
    rows,
    marks: templateMarks(template, workouts),
    primary: {
      label: day.isToday ? "Commencer" : "La faire aujourd'hui",
      action: { type: "start", templateId: template.id },
    },
    secondary:
      (day.isToday || isPast) && countSets(rows) > 0
        ? {
            label: "Déjà faite ?",
            action: {
              type: "log-done",
              target: { date: day.date, name: template.name, templateId: template.id },
            },
          }
        : null,
    isDue: day.isToday,
  };
}

/** Rien de prévu ce jour-là : la prochaine séance, prête si l'envie vient aujourd'hui. */
function restDay(
  day: WeekDayView,
  week: readonly WeekDayView[],
  templates: readonly PilotTemplate[],
  workouts: readonly SourceWorkout[],
): PilotDayView {
  const title = day.plan === null ? "Libre" : "Repos";
  const next = nextTrainingAfter(week, day.date);
  if (!next) return { ...EMPTY, title };
  const dayName = DAY_NAMES[next.dayOfWeek];
  const when = next.daysFromToday === 1 && day.isToday ? "demain" : dayName.toLocaleLowerCase();
  const nextId = next.day.kind === "template" ? next.day.templateId : null;
  const template = templates.find((t) => t.id === nextId) ?? null;
  const name = planDayLabel(next.day, template?.name);
  const rows = day.isToday && template ? templateRows(template) : [];
  return {
    ...EMPTY,
    title,
    detail: `Prochaine séance ${when}${rows.length > 0 ? "" : `, ${name}`}`,
    preview: rows.length > 0 ? name : null,
    rows,
    marks: rows.length > 0 && template ? templateMarks(template, workouts) : [],
    primary:
      template && rows.length > 0
        ? { label: "La faire aujourd'hui", action: { type: "start", templateId: template.id } }
        : null,
  };
}

/** Ce que montre l'écran pour ce jour. `null` : le plan ou les modèles ne sont pas encore lus. */
export function describePilotDay(input: {
  day: WeekDayView;
  today: string;
  week: readonly WeekDayView[];
  hasPlan: boolean;
  templates: readonly PilotTemplate[] | undefined;
  workouts: readonly SourceWorkout[] | undefined;
}): PilotDayView | null {
  const { day, today, week, hasPlan, templates, workouts } = input;
  if (!templates || !workouts) return null;

  const plannedId = day.plan?.kind === "template" ? day.plan.templateId : null;
  const template = templates.find((t) => t.id === plannedId) ?? null;
  // Un cours n'est pas de la musculation : la semaine ne le compte pas, mais il a bien été fait.
  const isDone = (workout: SourceWorkout) =>
    day.workoutIds.includes(workout.id) ||
    (template !== null &&
      courseOfTemplate(template) !== null &&
      workout.status === "completed" &&
      workout.date === day.date &&
      workout.name === template.name);
  const done = workouts.filter(isDone);
  if (done.length > 0) return doneDay(done, workouts);

  if (!hasPlan) {
    return {
      ...EMPTY,
      title: "Ta semaine est vide",
      detail: "Choisis tes jours une fois. Chaque séance t'attendra ici, prête à commencer.",
      primary: { label: "Planifier ma semaine", action: { type: "plan" } },
      secondary: CHOOSE,
      isDue: true,
    };
  }
  return day.plan === null || day.plan.kind === "rest"
    ? restDay(day, week, templates, workouts)
    : trainingDay(day, day.plan, template, workouts, today);
}
