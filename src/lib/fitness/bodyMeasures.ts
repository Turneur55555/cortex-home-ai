// Les mesures du corps : leur nom, leur unité, leurs bornes (les mêmes que la base), et où poser le mètre.
// Zéro React, zéro réseau.

import type { TapeField } from "@/lib/fitness/bodyBoard";
import { parseMeasure, WEIGHT_MAX_KG, WEIGHT_MIN_KG } from "@/lib/fitness/weightLog";

export type MeasureField = "weight" | TapeField | "neck" | "body_fat" | "muscle_mass";

interface MeasureDefinition {
  label: string;
  unit: "kg" | "cm" | "%";
  min: number;
  max: number;
  /** Où et comment la prendre, pour que deux mesures se comparent. */
  hint: string;
}

const ARM: Omit<MeasureDefinition, "label"> = {
  unit: "cm",
  min: 10,
  max: 100,
  hint: "Bras plié et contracté, au plus gros du biceps.",
};
const THIGH: Omit<MeasureDefinition, "label"> = {
  unit: "cm",
  min: 20,
  max: 150,
  hint: "Debout, au plus large, juste sous le pli de la fesse.",
};

export const MEASURES: Record<MeasureField, MeasureDefinition> = {
  weight: {
    label: "Poids",
    unit: "kg",
    min: WEIGHT_MIN_KG,
    max: WEIGHT_MAX_KG,
    hint: "Le matin, à jeun, avant de boire.",
  },
  waist: {
    label: "Taille",
    unit: "cm",
    min: 30,
    max: 250,
    hint: "Au niveau du nombril, ventre relâché.",
  },
  neck: {
    label: "Cou",
    unit: "cm",
    min: 15,
    max: 60,
    hint: "Juste sous la pomme d'Adam, le mètre à peine incliné vers l'avant.",
  },
  hips: {
    label: "Hanches",
    unit: "cm",
    min: 30,
    max: 250,
    hint: "Au plus large des fesses, pieds joints.",
  },
  chest: {
    label: "Poitrine",
    unit: "cm",
    min: 30,
    max: 250,
    hint: "Sur les mamelons, bras le long du corps, après avoir expiré.",
  },
  left_arm: { label: "Bras gauche", ...ARM },
  right_arm: { label: "Bras droit", ...ARM },
  left_thigh: { label: "Cuisse gauche", ...THIGH },
  right_thigh: { label: "Cuisse droite", ...THIGH },
  body_fat: {
    label: "Masse grasse",
    unit: "%",
    min: 1,
    max: 70,
    hint: "Ce qu'affiche ta balance ou ton examen.",
  },
  muscle_mass: {
    label: "Muscle",
    unit: "kg",
    min: 1,
    max: 100,
    hint: "La masse musculaire qu'affiche ta balance.",
  },
};

/** La valeur tapée, si elle est plausible pour cette mesure. */
export const parseMeasureOf = (field: MeasureField, text: string) =>
  parseMeasure(text, MEASURES[field].min, MEASURES[field].max);

/** Bras et cuisses vont par deux. */
export const OTHER_SIDE: Partial<Record<MeasureField, MeasureField>> = {
  left_arm: "right_arm",
  right_arm: "left_arm",
  left_thigh: "right_thigh",
  right_thigh: "left_thigh",
};
