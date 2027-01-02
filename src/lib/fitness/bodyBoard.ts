// Ce que montre la page Corps : les tours de mètre, l'année de poids, l'objectif qui ne tient plus, et ce
// que la balance dit des repas. Zéro React, zéro réseau, zéro couleur.

import { addDaysYMD } from "@/lib/dates";
import { KCAL_PER_KG_BODY_MASS } from "@/lib/fitness/energyConstants";
import type { BiologicalSex } from "@/lib/fitness/metabolism";
import { STRENGTH_FLOOR_DATE } from "@/lib/fitness/rpg/strengthGroups";
import { daysBetweenYMD } from "@/lib/fitness/todayCard";
import {
  conflictingTargetWeight,
  measureSeries,
  weighIns,
  weightAtBodyFat,
  type BodyFatMeasure,
  type DatedValue,
  type WeighIn,
} from "@/lib/fitness/weightLog";

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Au-delà d'un mois, une mesure dit d'où tu viens, plus où tu en es. */
export const isStale = (date: string, today: string) => daysBetweenYMD(date, today) > 30;

// ── Les tours de mètre ──────────────────────────────────────────────────────────

export const TAPE_FIELDS = [
  "chest",
  "waist",
  "hips",
  "left_arm",
  "right_arm",
  "left_thigh",
  "right_thigh",
] as const;
export type TapeField = (typeof TAPE_FIELDS)[number];

/** Trois tours le même jour font une séance de mesures ; un tour isolé n'en est pas une. */
const SESSION_MIN_TAPES = 3;
/** On compare à la plus ancienne séance des trois mois d'avant : d'une semaine à l'autre, rien ne bouge. */
const COMPARE_DAYS = 90;

/** Entre deux mesures, une cuisse ne change pas d'autant : c'est un short large qui a été mesuré. */
const LOOSE_SHORTS_CM = 4;
export const isLooseShorts = (cm: number, other: number) => cm - other > LOOSE_SHORTS_CM;

type TapeRow = { date: string; created_at?: string | null } & {
  [K in TapeField]?: number | null;
};

export interface TapeMeasure extends DatedValue {
  /** L'écart avec la séance de référence, si ce tour y a été pris. */
  delta: number | null;
}

export interface TapeBoard {
  /** La dernière séance de mesures ; `null` tant qu'il n'y en a aucune. */
  date: string | null;
  /** La séance à laquelle elle se compare. */
  since: string | null;
  measures: Record<TapeField, TapeMeasure | null>;
}

export function buildTapeBoard(rows: ReadonlyArray<TapeRow>): TapeBoard {
  const series = new Map(TAPE_FIELDS.map((field) => [field, measureSeries(rows, field)]));
  const tapesByDay = new Map<string, number>();
  for (const values of series.values()) {
    for (const { date } of values) tapesByDay.set(date, (tapesByDay.get(date) ?? 0) + 1);
  }
  const sessions = [...tapesByDay]
    .filter(([, tapes]) => tapes >= SESSION_MIN_TAPES)
    .map(([date]) => date)
    .sort();
  const date = sessions.at(-1) ?? null;
  const before = sessions.slice(0, -1);
  const since =
    before.find((day) => day >= addDaysYMD(date!, -COMPARE_DAYS)) ?? before.at(-1) ?? null;

  const measure = (field: TapeField): TapeMeasure | null => {
    const values = series.get(field)!;
    const last = values.at(-1);
    if (!last) return null;
    const reference = values.find((value) => value.date === since);
    if (!reference || last.date <= reference.date) return { ...last, delta: null };
    const isDressed =
      field.endsWith("thigh") &&
      (isLooseShorts(last.value, reference.value) || isLooseShorts(reference.value, last.value));
    return { ...last, delta: isDressed ? null : round1(last.value - reference.value) };
  };
  return {
    date,
    since,
    measures: Object.fromEntries(
      TAPE_FIELDS.map((field) => [field, measure(field)]),
    ) as TapeBoard["measures"],
  };
}

// ── L'année de poids ────────────────────────────────────────────────────────────

/** En dessous d'un kilo, un creux ou un sommet n'est qu'une pesée du matin. */
const TURN_KG = 1;

export interface YearStory {
  points: WeighIn[];
  /** Du premier au dernier jour pesé. */
  changeKg: number;
  /** Le creux (ou le sommet) d'où le poids est reparti, et ce qu'il a fait depuis. */
  turn: (WeighIn & { changeKg: number }) | null;
}

export function buildYearStory(
  rows: Parameters<typeof weighIns>[0],
  today: string,
): YearStory | null {
  const yearAgo = addDaysYMD(today, -365);
  const points = weighIns(rows, yearAgo > STRENGTH_FLOOR_DATE ? yearAgo : STRENGTH_FLOOR_DATE);
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const extreme = (sign: 1 | -1) =>
    points.reduce((best, point) => (sign * point.weightKg >= sign * best.weightKg ? point : best));
  const turn = [extreme(1), extreme(-1)]
    .filter(({ weightKg }) => {
      const before = weightKg - first.weightKg;
      const after = last.weightKg - weightKg;
      return Math.abs(before) >= TURN_KG && Math.abs(after) >= TURN_KG && before * after < 0;
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
  return {
    points,
    changeKg: round1(last.weightKg - first.weightKg),
    turn: turn ? { ...turn, changeKg: round1(last.weightKg - turn.weightKg) } : null,
  };
}

// ── L'objectif qui ne tient plus ────────────────────────────────────────────────

/** Le gras sans lequel le corps ne fonctionne plus (American Council on Exercise : 2 à 5 %, 10 à 13 %). */
const ESSENTIAL_FAT_PERCENT = { homme: 5, femme: 13 } as const;
/** Sec, athlétique, en forme : trois arrivées possibles. */
const REVIEW_PERCENTS = { homme: [10, 12, 15], femme: [18, 21, 25] } as const;

export interface GoalDoubt {
  /** `lean` : ce poids ne laisse plus de gras. `conflict` : le poids et le taux visés se contredisent. */
  kind: "lean" | "conflict";
  /** Le gras qui resterait au poids visé, à muscle égal. Négatif : il faudrait perdre du muscle. */
  fatLeftKg: number;
  /** La mesure sur laquelle repose le calcul. */
  measuredOn: string;
  choices: Array<{ percent: number; weightKg: number }>;
}

/** Un poids visé hors d'atteinte sans perdre de muscle, avec trois poids tenables à la place. */
export function buildGoalDoubt({
  targetWeightKg,
  targetBodyFatPercent,
  projectedWeightKg,
  measure,
  sex,
}: {
  targetWeightKg: number | null;
  targetBodyFatPercent: number | null;
  /** Le poids au taux visé d'après la composition actuelle, si elle est connue. */
  projectedWeightKg: number | null;
  /** La dernière mesure récente de masse grasse (`latestBodyFat`). */
  measure: BodyFatMeasure | null;
  sex: BiologicalSex | null;
}): GoalDoubt | null {
  if (targetWeightKg == null || !measure) return null;
  const leanKg = measure.weightKg * (1 - measure.bodyFatPercent / 100);
  const fatLeftKg = targetWeightKg - leanKg;
  const isLean = fatLeftKg / targetWeightKg < ESSENTIAL_FAT_PERCENT[sex ?? "homme"] / 100;
  const isConflict =
    conflictingTargetWeight({
      targetWeightKg,
      targetBodyFatPercent,
      projectedWeightKg: projectedWeightKg ?? weightAtBodyFat(measure, targetBodyFatPercent),
    }) !== null;
  if (!isLean && !isConflict) return null;
  return {
    kind: isLean ? "lean" : "conflict",
    fatLeftKg: round1(fatLeftKg),
    measuredOn: measure.date,
    choices: REVIEW_PERCENTS[sex ?? "homme"].map((percent) => ({
      percent,
      weightKg: Math.round(weightAtBodyFat(measure, percent)! * 2) / 2,
    })),
  };
}

// ── Ce que la balance dit des repas ─────────────────────────────────────────────

export const INTAKE_WINDOW_DAYS = 56;
/** Sans trois pesées au début de ces huit semaines, on part de plus loin plutôt que de se taire. */
const INTAKE_MAX_DAYS = 90;
const INTAKE_MIN_SPAN_DAYS = 21;
/** Une pesée isolée bouge d'un kilo : il en faut trois à chaque bout. */
const INTAKE_MIN_WEIGH_INS = 3;
const WEEK = 7;
/** En dessous, l'écart avec les calories visées n'est que du bruit. */
const INTAKE_GAP_KCAL = 150;

interface BalanceIntake {
  /** Ce que tu as mangé en moyenne par jour, arrondi à 50. */
  kcal: number;
  /** Du premier au dernier jour pesé de la période. */
  from: string;
  to: string;
}

/**
 * Le poids qui monte ou qui descend dit ce qui a été mangé, repas notés ou non : la dépense, plus
 * l'énergie des kilos pris. `null` sans pesées assez nombreuses, récentes et espacées pour le dire.
 *
 * La période part de la première semaine bien pesée des huit dernières. S'il n'y en a pas, elle part de
 * la plus récente d'avant : une seule pesée sortie de la fenêtre à minuit faisait disparaître le chiffre
 * pour trois semaines (30/12/2026).
 */
export function intakeFromBalance(
  points: readonly WeighIn[],
  needsKcal: number,
  today: string,
): BalanceIntake | null {
  const known = points.filter(({ date }) => date >= addDaysYMD(today, -INTAKE_MAX_DAYS));
  const to = known.at(-1)?.date;
  if (!to || daysBetweenYMD(to, today) > WEEK) return null;

  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  /** Les pesées d'une même semaine, réunies en une seule. */
  const average = (week: readonly WeighIn[]) =>
    week.length < INTAKE_MIN_WEIGH_INS
      ? null
      : {
          day: mean(week.map(({ date }) => daysBetweenYMD(known[0].date, date))),
          kg: mean(week.map(({ weightKg }) => weightKg)),
        };
  const end = average(known.filter(({ date }) => daysBetweenYMD(date, to) < WEEK));
  if (!end) return null;

  const window = addDaysYMD(today, -INTAKE_WINDOW_DAYS);
  const starts = [
    ...known.filter(({ date }) => date >= window),
    ...known.filter(({ date }) => date < window).reverse(),
  ];
  for (const { date: from } of starts) {
    const start = average(
      known.filter(({ date }) => date >= from && daysBetweenYMD(from, date) < WEEK),
    );
    const days = start ? end.day - start.day : 0;
    if (!start || days < INTAKE_MIN_SPAN_DAYS) continue;
    const surplus = ((end.kg - start.kg) * KCAL_PER_KG_BODY_MASS) / days;
    return { kcal: Math.round((needsKcal + surplus) / 50) * 50, from, to };
  }
  return null;
}

export type IntakeReading =
  /** Mangé comme prévu. */
  | { kind: "match" }
  | { kind: "less" }
  /** Plus que prévu, et des journées ne sont pas notées en entier. */
  | { kind: "unlogged"; missing: number; days: number }
  /** Plus que prévu, alors que presque tout est noté. */
  | { kind: "portions" };

/** Pourquoi la balance et les calories visées ne disent pas la même chose. */
export function readIntake({
  intake,
  targetKcal,
  completeDates,
  today,
}: {
  intake: BalanceIntake;
  targetKcal: number;
  completeDates: ReadonlySet<string>;
  today: string;
}): IntakeReading {
  const gap = intake.kcal - targetKcal;
  if (Math.abs(gap) < INTAKE_GAP_KCAL) return { kind: "match" };
  if (gap < 0) return { kind: "less" };
  // Les repas ne se lisent que sur huit semaines, même quand les pesées remontent plus loin.
  const window = addDaysYMD(today, -INTAKE_WINDOW_DAYS);
  const since = intake.from > window ? intake.from : window;
  const days = daysBetweenYMD(since, today);
  const missing = Array.from({ length: days }, (_, i) => addDaysYMD(since, i)).filter(
    (date) => !completeDates.has(date),
  ).length;
  return missing * 4 >= days ? { kind: "unlogged", missing, days } : { kind: "portions" };
}
