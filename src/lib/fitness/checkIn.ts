// « Faire le point » : le mètre et la balance, une question à la fois, en UNE ligne de mesures. Zéro
// React, zéro réseau.

import type { TapeField } from "@/lib/fitness/bodyBoard";
import type { MeasureField } from "@/lib/fitness/bodyMeasures";
import { estimateBodyFatFromMeasurements } from "@/lib/fitness/bodyFatMeasurements";
import type { BiologicalSex } from "@/lib/fitness/metabolism";
import { measureSeries, type DatedValue } from "@/lib/fitness/weightLog";

/** Dans l'ordre du geste : la balance, puis le mètre de haut en bas du tronc, puis les membres. */
export const CHECK_IN_FIELDS = [
  "weight",
  "waist",
  "neck",
  "hips",
  "chest",
  "left_arm",
  "right_arm",
  "left_thigh",
  "right_thigh",
] as const satisfies readonly MeasureField[];

export type CheckInValues = Partial<Record<MeasureField, number>>;

/** Où en est le point, gardé sur l'appareil : un appel ou une notification ne fait rien perdre. */
export interface CheckInDraft {
  date: string;
  step: number;
  values: CheckInValues;
}

type Rows = ReadonlyArray<
  { date: string; created_at?: string | null } & { [K in MeasureField]?: number | null }
>;

/** La dernière valeur connue de chaque mesure, avant ce point. */
export function lastKnownMeasures(
  rows: Rows,
  fields: readonly MeasureField[],
): Map<MeasureField, DatedValue> {
  return new Map(
    fields.flatMap((field) => {
      const last = measureSeries(rows, field).at(-1);
      return last ? [[field, last] as const] : [];
    }),
  );
}

interface FatContext {
  heightCm: number | null;
  sex: BiologicalSex | null;
}

/** La masse grasse d'après le mètre (méthode de l'US Navy), si tout ce qu'il faut vient d'être mesuré. */
export function fatFromTape(values: CheckInValues, { heightCm, sex }: FatContext): number | null {
  return estimateBodyFatFromMeasurements({
    sex,
    heightCm,
    waistCm: values.waist ?? null,
    neckCm: values.neck ?? null,
    hipCm: values.hips ?? null,
  }).bodyFatPercent;
}

type TapeColumns = Partial<Record<TapeField | "neck" | "weight" | "muscle_mass", number>>;

/**
 * La ligne à enregistrer. Une masse grasse lue sur la balance l'emporte sur celle du mètre ; chacune dit
 * d'où elle vient, avec la taille et le sexe qui ont servi au calcul.
 */
export function checkInRow(date: string, values: CheckInValues, context: FatContext) {
  const { body_fat: read, ...measures } = values;
  const row = { date, ...(measures as TapeColumns) };
  if (read !== undefined) return { ...row, body_fat: read, body_fat_method: "bioimpedance" };
  const estimated = fatFromTape(values, context);
  if (estimated === null) return row;
  return {
    ...row,
    body_fat: estimated,
    body_fat_method: "measurements",
    body_fat_formula: "navy_v1",
    body_fat_height_cm: context.heightCm,
    body_fat_sex: context.sex,
  };
}
