/**
 * CHRONIQUES, « LA SEMAINE EN GRAND » (choix de Nathan sur maquette, 29/12/2026) — la règle, en pur.
 *
 * Une barre par semaine depuis la première séance notée en détail, et le détail d'UNE semaine : les
 * familles musculaires, les jours, les records, les chiffres. Zéro React, zéro couleur.
 *
 * Aucun calcul propre : les chiffres d'une semaine sont ceux de `weeklyReport.ts` (la carte partagée
 * et l'Accueil disent la même chose), les familles ceux de `chronicles.ts`, le total depuis le départ
 * celui de `progress.ts`.
 */

import { addDaysYMD } from "@/lib/dates";
import { computeFamilyWork, type FamilyWork, type WorkoutLike } from "@/lib/fitness/chronicles";
import { courseOfMetadata } from "@/lib/fitness/courses";
import { buildProgress, sessionsSinceStart, type Progress } from "@/lib/fitness/progress";
import { plausibleDurationMinutes } from "@/lib/fitness/sessionDuration";
import { workoutTonnage } from "@/lib/fitness/strength";
import {
  buildWeekView,
  DAY_INITIALS,
  isoDayOf,
  resolveWeeklyPlan,
  summarizeWeek,
} from "@/lib/fitness/weeklyPlan";
import {
  buildWeeklyReports,
  isoWeekNumber,
  isWeekStart,
  weekRangeLabel,
  weekStartOf,
  weekYear,
  type ReportPlanRow,
  type ReportWorkout,
  type WeeklyReport,
} from "@/lib/fitness/weeklyReport";
import { groupBy } from "@/lib/groupBy";

// ── Intensité d'une famille ─────────────────────────────────────────────

/** De 0 (pas travaillée) à 4 (sept tonnes et plus dans la semaine). */
export type Heat = 0 | 1 | 2 | 3 | 4;

/** Paliers en kilos par semaine, les mêmes pour toutes les familles et toutes les semaines : une
 *  couleur veut toujours dire la même charge de travail. */
const HEAT_STEPS_KG = [2000, 4000, 7000] as const;

export interface HeatedFamily extends FamilyWork {
  heat: Heat;
}

function heatOf({ volume, sets }: FamilyWork, weeks: number): Heat {
  if (sets === 0) return 0;
  // Des séries sans charge (abdos au sol) sont du travail : jamais éteintes.
  const weekly = volume / weeks;
  return (1 + HEAT_STEPS_KG.filter((step) => weekly >= step).length) as Heat;
}

/** `weeks` : sur combien de semaines ce travail a été fait. */
export const heatFamilies = (work: readonly FamilyWork[], weeks = 1): HeatedFamily[] =>
  work.map((family) => ({ ...family, heat: heatOf(family, Math.max(1, weeks)) }));

// ── Formes ──────────────────────────────────────────────────────────────

export interface WeekBar {
  weekStart: string;
  tonnageKg: number;
  records: number;
}

export interface BoardSession {
  id: string;
  name: string;
  /** Musculation : la famille la plus travaillée (« Dos »). Sinon le cours (« Lagree »). */
  label: string;
  isMuscu: boolean;
  tonnageKg: number;
  /** `null` si la durée n'est pas notée, ou n'est pas plausible. */
  minutes: number | null;
}

export interface BoardDay {
  date: string;
  initial: string;
  /** Musculation d'abord, puis les cours. */
  sessions: BoardSession[];
  tonnageKg: number;
  when: "past" | "today" | "future";
}

export interface WeekBoard {
  weekStart: string;
  number: number;
  /** « 14 au 20 décembre », avec l'année quand ce n'est pas celle d'aujourd'hui. */
  range: string;
  isCurrent: boolean;
  /** `null` : aucune séance de musculation cette semaine-là. */
  report: WeeklyReport | null;
  families: HeatedFamily[];
  days: BoardDay[];
  /** Semaine en cours : jours d'entraînement tenus et prévus. `null` sans plan, ou semaine passée. */
  plan: { done: number; planned: number } | null;
}

export interface OverallBoard<W> {
  progress: Progress<W>;
  /** Semaines où il y a eu au moins une séance de musculation. */
  trainedWeeks: number;
  sets: number;
  families: HeatedFamily[];
}

/** Tout ce qui se calcule une fois pour toutes les semaines. */
export interface WeekBook<W> {
  today: string;
  /** De la plus ancienne à la semaine en cours, sans trou. */
  bars: WeekBar[];
  /** La plus grosse semaine et la plus grosse journée : l'échelle des barres, la même partout. */
  maxWeekKg: number;
  maxDayKg: number;
  /** La semaine montrée à l'ouverture. */
  defaultWeek: string;
  sessionsByWeek: ReadonlyMap<string, W[]>;
  reports: ReadonlyMap<string, WeeklyReport>;
  planRows: readonly ReportPlanRow[];
  overall: OverallBoard<W>;
}

export type BoardWorkout = WorkoutLike & ReportWorkout;

// ── Séances ─────────────────────────────────────────────────────────────

const isMuscu = (w: { discipline?: string | null }) => (w.discipline ?? "muscu") === "muscu";

const OTHER_LABELS: Record<string, string> = {
  cardio: "Cardio",
  hyrox: "HYROX",
  course: "Course",
};

/** La famille qui a le plus porté la séance : le tonnage, ou les séries quand rien n'est chargé. */
function mainFamily(workout: BoardWorkout): string | null {
  const [top] = computeFamilyWork([workout]).sort((a, b) => b.volume - a.volume || b.sets - a.sets);
  return top.sets > 0 ? top.name : null;
}

function labelOf(workout: BoardWorkout): string {
  if (isMuscu(workout)) return mainFamily(workout) ?? "Séance";
  const course = courseOfMetadata(workout.metadata);
  if (course) return course.name;
  // Les premiers cours de Lagree (juillet) n'étaient pas rattachés au cours.
  if (/lagree/i.test(workout.name)) return "Lagree";
  return OTHER_LABELS[workout.discipline ?? ""] ?? "Cours";
}

function toBoardSession(workout: BoardWorkout): BoardSession {
  return {
    id: workout.id,
    name: workout.name.trim() || "Séance",
    label: labelOf(workout),
    isMuscu: isMuscu(workout),
    tonnageKg: isMuscu(workout) ? Math.round(workoutTonnage(workout.exercises ?? [])) : 0,
    minutes: plausibleDurationMinutes(workout.duration_minutes),
  };
}

// ── Le livre des semaines ───────────────────────────────────────────────

export function buildWeekBook<W extends BoardWorkout>({
  workouts,
  planRows,
  today,
}: {
  workouts: readonly W[];
  planRows: readonly ReportPlanRow[];
  /** Aujourd'hui, date locale. */
  today: string;
}): WeekBook<W> {
  const sessions = sessionsSinceStart(workouts);
  const progress = buildProgress(sessions);
  const current = weekStartOf(today);
  const first = weekStartOf(progress.startDate ?? today);
  const sessionsByWeek = groupBy(sessions, (w) => weekStartOf(w.date));
  const reports = buildWeeklyReports({ workouts, planRows, from: first });

  const bars: WeekBar[] = [];
  for (let weekStart = first; weekStart <= current; weekStart = addDaysYMD(weekStart, 7)) {
    const report = reports.get(weekStart);
    bars.push({
      weekStart,
      tonnageKg: report?.volumeKg ?? 0,
      records: report?.records.length ?? 0,
    });
  }

  const byDay = groupBy(sessions.filter(isMuscu), (w) => w.date);
  const dayTotals = [...byDay.values()].map((day) =>
    day.reduce((sum, w) => sum + workoutTonnage(w.exercises ?? []), 0),
  );
  const lastTrained = [...bars].reverse().find((bar) => sessionsByWeek.has(bar.weekStart));

  return {
    today,
    bars,
    maxWeekKg: Math.max(0, ...bars.map((bar) => bar.tonnageKg)),
    maxDayKg: Math.max(0, ...dayTotals),
    defaultWeek: lastTrained?.weekStart ?? current,
    sessionsByWeek,
    reports,
    planRows,
    overall: {
      progress,
      trainedWeeks: reports.size,
      sets: [...reports.values()].reduce((sum, report) => sum + report.sets, 0),
      families: heatFamilies(computeFamilyWork(sessions), reports.size),
    },
  };
}

/** La semaine demandée si elle est dans le livre, sinon celle d'ouverture : un lien périmé ou tapé à
 *  la main ne donne jamais un écran vide. */
export function resolveWeek(book: WeekBook<unknown>, requested: string | undefined): string {
  if (requested && isWeekStart(requested) && book.bars.some((b) => b.weekStart === requested)) {
    return requested;
  }
  return book.defaultWeek;
}

export function buildWeekBoard<W extends BoardWorkout>(
  book: WeekBook<W>,
  weekStart: string,
): WeekBoard {
  const { today, planRows } = book;
  const sessions = book.sessionsByWeek.get(weekStart) ?? [];
  const isCurrent = weekStart === weekStartOf(today);
  const byDate = groupBy(sessions, (w) => w.date);

  const days = Array.from({ length: 7 }, (_, index): BoardDay => {
    const date = addDaysYMD(weekStart, index);
    const boarded = [...(byDate.get(date) ?? [])]
      .sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""))
      .map(toBoardSession)
      .sort((a, b) => Number(b.isMuscu) - Number(a.isMuscu) || b.tonnageKg - a.tonnageKg);
    return {
      date,
      initial: DAY_INITIALS[isoDayOf(date)],
      sessions: boarded,
      tonnageKg: boarded.reduce((sum, session) => sum + session.tonnageKg, 0),
      when: date < today ? "past" : date === today ? "today" : "future",
    };
  });

  const summary = isCurrent
    ? summarizeWeek(buildWeekView(resolveWeeklyPlan(planRows), sessions, today))
    : null;
  const range = weekRangeLabel(weekStart);
  // À cheval sur le nouvel an, la semaine touche l'année d'aujourd'hui : l'année ne sert à rien.
  const isThisYear = [weekStart, addDaysYMD(weekStart, 6)].some(
    (date) => date.slice(0, 4) === today.slice(0, 4),
  );

  return {
    weekStart,
    number: isoWeekNumber(weekStart),
    range: isThisYear ? range : `${range} ${weekYear(weekStart)}`,
    isCurrent,
    report: book.reports.get(weekStart) ?? null,
    families: heatFamilies(computeFamilyWork(sessions)),
    days,
    plan:
      summary && summary.plannedDays > 0
        ? { done: summary.doneDays, planned: summary.plannedDays }
        : null,
  };
}

// ── Les barres à l'écran ────────────────────────────────────────────────

/** Au-delà, les barres deviennent trop fines pour le doigt. */
export const MAX_BARS_SHOWN = 30;

/**
 * Les barres affichées : toutes tant qu'elles tiennent, sinon une fenêtre de trente semaines. Elle
 * finit à la semaine en cours, et recule juste assez pour contenir la semaine choisie.
 */
export function visibleBars(bars: readonly WeekBar[], selected: string): WeekBar[] {
  if (bars.length <= MAX_BARS_SHOWN) return [...bars];
  const index = bars.findIndex((bar) => bar.weekStart === selected);
  const latestStart = bars.length - MAX_BARS_SHOWN;
  // Deux semaines d'avance sur le bord gauche : on voit qu'il en reste avant.
  const start = index < 0 ? latestStart : Math.max(0, Math.min(latestStart, index - 2));
  return bars.slice(start, start + MAX_BARS_SHOWN);
}

/** « juin », « juil. »… sous la première barre de chaque mois, sans jamais se chevaucher. */
export function monthTicks(bars: readonly WeekBar[]): Array<{ index: number; label: string }> {
  const ticks: Array<{ index: number; label: string }> = [];
  let month = "";
  bars.forEach((bar, index) => {
    // Le jeudi décide du mois de la semaine, comme il décide de son année.
    const thursday = addDaysYMD(bar.weekStart, 3);
    if (thursday.slice(0, 7) === month) return;
    month = thursday.slice(0, 7);
    const label = new Date(`${thursday}T12:00:00`).toLocaleDateString("fr-FR", { month: "short" });
    const previous = ticks.at(-1);
    if (previous && index - previous.index < 2) ticks.pop();
    ticks.push({ index, label });
  });
  // Trop près du bord droit, le mot déborderait de l'écran.
  if (ticks.length > 1 && bars.length - ticks.at(-1)!.index < 2) ticks.pop();
  return ticks;
}
