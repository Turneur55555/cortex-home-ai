// Pure domain helpers for body tracking (Corps module).
// No React, no Supabase, no UI tokens.

import { addDaysYMD } from "@/lib/dates";

export type BodyField =
  | "chest"
  | "waist"
  | "hips"
  | "left_arm"
  | "right_arm"
  | "left_thigh"
  | "right_thigh";

type TrendDirection = "good" | "bad" | "neutral";

/**
 * Returns the semantic direction for a measurement field.
 * - "up-is-good"  → muscles (bras, cuisses)
 * - "down-is-good" → waist / hips
 * - "neutral" → poitrine (peut être musculaire ou graisseuse)
 */
export function directionForField(field: BodyField, delta: number): TrendDirection {
  if (delta === 0) return "neutral";
  const up = delta > 0;
  switch (field) {
    case "waist":
    case "hips":
      return up ? "bad" : "good";
    case "left_arm":
    case "right_arm":
    case "left_thigh":
    case "right_thigh":
      return up ? "good" : "bad";
    case "chest":
    default:
      return "neutral";
  }
}

/**
 * Second most recent non-null value for `field` — i.e. the value before the
 * currently displayed "latest" value. Enables correct deltas even when the
 * newest row only fills one field and leaves the others null.
 * Rows are expected sorted by date DESC (as returned by useBodyMeasurements).
 */
export function findPreviousValue<T extends Record<string, unknown>>(
  rows: ReadonlyArray<T> | undefined,
  field: keyof T,
): number | null {
  if (!rows || rows.length < 2) return null;
  let seenLatest = false;
  for (const r of rows) {
    const v = r[field];
    if (typeof v === "number" && Number.isFinite(v)) {
      if (!seenLatest) {
        seenLatest = true;
        continue;
      }
      return v;
    }
  }
  return null;
}

/**
 * Latest non-null value for `field` across all rows (sorted DESC by date).
 * Ensures that adding a measurement for one field doesn't hide the previous
 * values of other fields.
 */
export function findLatestValue<T extends Record<string, unknown>>(
  rows: ReadonlyArray<T> | undefined,
  field: keyof T,
): number | null {
  if (!rows || rows.length === 0) return null;
  for (let i = 0; i < rows.length; i++) {
    const v = rows[i][field];
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

/**
 * 7-day centered/trailing moving average over a series of {date, value}.
 * Trailing window (last N points incl. current) — adapté au mobile.
 */
export function movingAverage(
  series: ReadonlyArray<{ date: string; value: number | null }>,
  windowSize = 7,
): Array<{ date: string; value: number | null; avg: number | null }> {
  const out: Array<{ date: string; value: number | null; avg: number | null }> = [];
  for (let i = 0; i < series.length; i++) {
    const start = Math.max(0, i - windowSize + 1);
    let sum = 0;
    let n = 0;
    for (let j = start; j <= i; j++) {
      const v = series[j].value;
      if (v != null && Number.isFinite(v)) {
        sum += v;
        n++;
      }
    }
    out.push({
      date: series[i].date,
      value: series[i].value,
      avg: n > 0 ? Math.round((sum / n) * 10) / 10 : null,
    });
  }
  return out;
}

/** Fenêtre examinée, et ce qu'il faut y trouver pour oser le mot « plateau ». */
const PLATEAU_WINDOW_DAYS = 21;
const PLATEAU_MIN_SPAN_DAYS = 14;
const PLATEAU_MIN_WEIGH_INS = 4;
const PLATEAU_MAX_SPREAD_KG = 0.3;

/**
 * Le poids ne bouge plus : écart-type sous 0,3 kg, sur des pesées étalées sur deux semaines au moins.
 * Sans cette durée, quatre pesées de la même semaine passaient pour un plateau (27/12/2026).
 */
export function detectPlateau(
  rows: ReadonlyArray<{ date: string; weight: number | null }>,
  today: string,
): boolean {
  const cutoff = addDaysYMD(today, -PLATEAU_WINDOW_DAYS);
  const recent = rows.filter((row) => row.weight != null && row.date >= cutoff);
  if (recent.length < PLATEAU_MIN_WEIGH_INS) return false;
  const dates = recent.map((row) => row.date).sort();
  if (dates[dates.length - 1] < addDaysYMD(dates[0], PLATEAU_MIN_SPAN_DAYS)) return false;
  const weights = recent.map((row) => row.weight!);
  const mean = weights.reduce((sum, weight) => sum + weight, 0) / weights.length;
  const variance = weights.reduce((sum, weight) => sum + (weight - mean) ** 2, 0) / weights.length;
  return Math.sqrt(variance) < PLATEAU_MAX_SPREAD_KG;
}

/**
 * Score forme global (0-100), à but motivationnel — pas médical.
 * Combine régularité de saisie + tendance favorable MG/MM.
 */
export function computeFormScore(
  rows: ReadonlyArray<{
    date: string;
    weight: number | null;
    body_fat: number | null;
    muscle_mass: number | null;
  }>,
): number {
  if (rows.length === 0) return 0;

  // 1) Consistency: nombre de semaines (sur 4) avec au moins une mesure (40 pts max)
  const now = new Date();
  const weeks = new Set<string>();
  for (const r of rows) {
    const d = new Date(r.date + "T00:00:00");
    const diffDays = (now.getTime() - d.getTime()) / 86400000;
    if (diffDays >= 0 && diffDays <= 28) {
      const wk = Math.floor(diffDays / 7);
      weeks.add(String(wk));
    }
  }
  const consistency = Math.min(40, weeks.size * 10);

  // 2) Body fat trend (30 pts) — comparer dernière vs il y a ~30j
  const sortedDesc = [...rows].sort((a, b) => b.date.localeCompare(a.date));
  const bfRecent = sortedDesc.find((r) => r.body_fat != null)?.body_fat ?? null;
  const bfOld =
    sortedDesc.find((r) => {
      const d = new Date(r.date + "T00:00:00");
      const diff = (now.getTime() - d.getTime()) / 86400000;
      return diff >= 21 && r.body_fat != null;
    })?.body_fat ?? null;
  let bodyFat = 15; // neutre si pas de données
  if (bfRecent != null && bfOld != null) {
    bodyFat = bfRecent < bfOld ? 30 : bfRecent === bfOld ? 15 : 5;
  }

  // 3) Muscle mass trend (30 pts)
  const mmRecent = sortedDesc.find((r) => r.muscle_mass != null)?.muscle_mass ?? null;
  const mmOld =
    sortedDesc.find((r) => {
      const d = new Date(r.date + "T00:00:00");
      const diff = (now.getTime() - d.getTime()) / 86400000;
      return diff >= 21 && r.muscle_mass != null;
    })?.muscle_mass ?? null;
  let muscle = 15;
  if (mmRecent != null && mmOld != null) {
    muscle = mmRecent > mmOld ? 30 : mmRecent === mmOld ? 15 : 5;
  }

  return Math.round(consistency + bodyFat + muscle);
}
