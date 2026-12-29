// Le poids et les mesures au fil du temps — zéro React, zéro réseau.

import { daysBetweenYMD } from "@/lib/fitness/todayCard";

export interface WeighIn {
  date: string;
  weightKg: number;
}

/** À partir de là, relier deux pesées d'un trait plein inventerait une évolution. */
export const SILENCE_DAYS = 14;
/** En dessous de cet écart, « 60 kg » et « 12 % » décrivent le même corps. */
const CONFLICT_KG = 3;

/** Une pesée isolée bouge d'un kilo après un repas salé : on compare des moyennes. */
const TREND_DAYS = 7;

const round1 = (value: number) => Math.round(value * 10) / 10;

/** « 78,4 » : virgule décimale. */
export const formatWeightKg = (kg: number): string =>
  kg.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

/** « −4,2 », « +1,5 », « 0 » : virgule décimale, vrai signe moins (U+2212), jamais « -0 ». */
export function formatSignedKg(kg: number): string {
  const value = round1(kg);
  if (value === 0) return "0";
  return `${value < 0 ? "−" : "+"}${formatWeightKg(Math.abs(value))}`;
}

/** Bornes plausibles, les mêmes que la base (`body_tracking.weight`). */
export const WEIGHT_MIN_KG = 30;
export const WEIGHT_MAX_KG = 300;

/** « 71,7 », « 71.7 » → 71.7 ; toute saisie inexploitable → `null`, jamais un nombre inventé. */
export function parseMeasure(text: string, min: number, max: number): number | null {
  const value = Number(text.trim().replace(",", "."));
  if (text.trim() === "" || !Number.isFinite(value)) return null;
  return value < min || value > max ? null : round1(value);
}

export const parseWeightKg = (text: string) => parseMeasure(text, WEIGHT_MIN_KG, WEIGHT_MAX_KG);

export interface DatedValue {
  date: string;
  value: number;
}

/** Une valeur par jour (la dernière saisie gagne), de la plus ancienne à la plus récente. */
export function measureSeries<Field extends string>(
  rows: ReadonlyArray<
    { date: string; created_at?: string | null } & { [K in Field]?: number | null }
  >,
  field: Field,
  from = "",
): DatedValue[] {
  const byDay = new Map<string, { value: number; at: string }>();
  for (const row of rows) {
    const value = row[field];
    if (value == null || row.date < from) continue;
    const at = row.created_at ?? "";
    const known = byDay.get(row.date);
    if (!known || at > known.at) byDay.set(row.date, { value, at });
  }
  return [...byDay]
    .map(([date, { value }]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Les pesées, une par jour. */
export const weighIns = (
  rows: ReadonlyArray<{ date: string; weight: number | null; created_at?: string | null }>,
  from = "",
): WeighIn[] =>
  measureSeries(rows, "weight", from).map(({ date, value }) => ({ date, weightKg: value }));

/** Chaque pesée devient la moyenne de ses 7 derniers jours, au dixième. */
export function smoothWeighIns(points: readonly WeighIn[]): WeighIn[] {
  return points.map(({ date }, index) => {
    let from = index;
    while (from > 0 && daysBetweenYMD(points[from - 1].date, date) < TREND_DAYS) from -= 1;
    const recent = points.slice(from, index + 1);
    const total = recent.reduce((sum, point) => sum + point.weightKg, 0);
    return { date, weightKg: round1(total / recent.length) };
  });
}

/** Les tronçons réellement mesurés : un silence coupe la courbe. */
export function splitAtGaps(points: readonly WeighIn[]): WeighIn[][] {
  const parts: WeighIn[][] = [];
  for (const point of points) {
    const current = parts.at(-1);
    const previous = current?.at(-1);
    if (current && previous && daysBetweenYMD(previous.date, point.date) < SILENCE_DAYS) {
      current.push(point);
    } else parts.push([point]);
  }
  return parts;
}

/** Jours sans pesée, quand il y en a assez pour que ça compte. */
export function silenceDays(points: readonly WeighIn[], today: string): number | null {
  const last = points.at(-1);
  if (!last) return null;
  const days = daysBetweenYMD(last.date, today);
  return days >= SILENCE_DAYS ? days : null;
}

/** Une masse grasse plus vieille que ça ne décrit plus le corps d'aujourd'hui. */
const BODY_FAT_MAX_AGE_DAYS = 90;

export interface BodyFatMeasure {
  date: string;
  weightKg: number;
  bodyFatPercent: number;
}

/** La dernière mesure récente qui porte À LA FOIS le poids et la masse grasse. */
export function latestBodyFat(
  rows: ReadonlyArray<{ date: string; weight: number | null; body_fat: number | null }>,
  today: string,
): BodyFatMeasure | null {
  let latest: BodyFatMeasure | null = null;
  for (const { date, weight, body_fat: bodyFatPercent } of rows) {
    if (weight == null || bodyFatPercent == null) continue;
    if (latest && date <= latest.date) continue;
    latest = { date, weightKg: weight, bodyFatPercent };
  }
  return latest && daysBetweenYMD(latest.date, today) <= BODY_FAT_MAX_AGE_DAYS ? latest : null;
}

/** Le poids à `targetPercent` de masse grasse, si la masse maigre ne bouge pas. */
export function weightAtBodyFat(
  measure: Omit<BodyFatMeasure, "date"> | null,
  targetPercent: number | null,
): number | null {
  if (!measure || targetPercent == null || targetPercent <= 0 || targetPercent >= 60) return null;
  const leanKg = measure.weightKg * (1 - measure.bodyFatPercent / 100);
  return leanKg / (1 - targetPercent / 100);
}

/**
 * Un poids visé et un taux de masse grasse visé peuvent se contredire. À masse maigre constante,
 * `projectedWeightKg` est le poids qui correspond au taux ; s'il est loin du poids visé, atteindre
 * les deux voudrait dire perdre du muscle. Renvoie ce poids arrondi au demi-kilo, sinon `null`.
 */
export function conflictingTargetWeight(input: {
  targetWeightKg: number | null;
  targetBodyFatPercent: number | null;
  projectedWeightKg: number | null;
}): number | null {
  const { targetWeightKg, targetBodyFatPercent, projectedWeightKg } = input;
  if (targetWeightKg == null || targetBodyFatPercent == null || projectedWeightKg == null) {
    return null;
  }
  if (Math.abs(projectedWeightKg - targetWeightKg) < CONFLICT_KG) return null;
  return Math.round(projectedWeightKg * 2) / 2;
}
