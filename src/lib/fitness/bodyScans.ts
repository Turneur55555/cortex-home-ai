// « Mes scans » : les derniers rapports du scanner corporel, côte à côte, et où chaque chiffre est écrit
// dans le PDF. Zéro React, zéro réseau, zéro couleur.

import { writtenDay } from "@/lib/dates";
import { isLooseShorts } from "@/lib/fitness/bodyBoard";
import type { PageFrame } from "@/lib/pdf";
import type { ScanFigure, ScanSpot } from "../../../supabase/functions/_shared/visbody.ts";

/** Trois colonnes, pas une de plus (demande de Nathan, 02/01/2027). */
export const SCANS_SHOWN = 3;

export interface BodyScan {
  id: string;
  /** L'heure imprimée sur le rapport : « 2030-05-04T09:15:30 ». */
  takenAt: string;
  figures: Partial<Record<ScanFigure, number>>;
  spots: Partial<Record<ScanFigure, ScanSpot>>;
  /** Le PDF d'où viennent les chiffres. */
  storagePath: string;
}

// ── Les lignes du tableau ───────────────────────────────────────────────────────

export interface ScanRow {
  figure: ScanFigure;
  label: string;
  unit: string;
  /** Le nom en entier, hors du tableau. */
  name: string;
}
interface ScanGroup {
  title?: string;
  rows: ScanRow[];
}

const row = (figure: ScanFigure, label: string, unit = "", name = label): ScanRow => ({
  figure,
  label,
  unit,
  name,
});
const limbs = (tissue: "fat" | "muscle", name: string): ScanGroup => ({
  title: `${name} par membre`,
  rows: [
    row(`${tissue}_left_arm`, "Bras gauche", "kg", `${name} du bras gauche`),
    row(`${tissue}_right_arm`, "Bras droit", "kg", `${name} du bras droit`),
    row(`${tissue}_trunk`, "Tronc", "kg", `${name} du tronc`),
    row(`${tissue}_left_leg`, "Jambe gauche", "kg", `${name} de la jambe gauche`),
    row(`${tissue}_right_leg`, "Jambe droite", "kg", `${name} de la jambe droite`),
  ],
});

const WEIGHT = row("weight", "Poids", "kg");
const FAT = [row("body_fat", "Gras", "%"), row("fat_mass", "Gras", "kg")];
const MUSCLE = row("muscle_mass", "Muscle", "kg");
const VISCERAL = row("visceral_fat", "Gras viscéral");
const TRUNK = [row("neck", "Cou", "cm"), row("chest", "Poitrine", "cm")];
const WAIST = row("waist", "Taille", "cm");
const HIPS = row("hips", "Hanches", "cm");
const ARMS = [row("left_arm", "Bras gauche", "cm"), row("right_arm", "Bras droit", "cm")];
const THIGHS = [
  row("left_thigh", "Cuisse gauche", "cm"),
  row("right_thigh", "Cuisse droite", "cm"),
];
const LEFT_CALF = row("left_calf", "Mollet gauche", "cm");

/** L'essentiel, puis les trois pages du rapport en entier. */
export type ScanTab = "main" | "composition" | "tapes" | "posture";
export const SCAN_TABS: Record<ScanTab, { label: string; groups: ScanGroup[] }> = {
  main: {
    label: "L'essentiel",
    groups: [
      {
        rows: [
          WEIGHT,
          ...FAT,
          MUSCLE,
          VISCERAL,
          ...TRUNK,
          WAIST,
          HIPS,
          ...ARMS,
          ...THIGHS,
          LEFT_CALF,
          row("posture_score", "Posture", "/100"),
        ],
      },
    ],
  },
  composition: {
    label: "Composition",
    groups: [
      {
        rows: [
          row("body_score", "Note", "/100", "Note de composition"),
          WEIGHT,
          ...FAT,
          VISCERAL,
          row("lean_mass", "Masse maigre", "kg"),
          MUSCLE,
          row("skeletal_muscle", "Muscle squelettique", "kg"),
          row("protein", "Protéines", "kg"),
          row("minerals", "Minéraux", "kg"),
          row("body_water", "Eau", "kg"),
          row("intracellular_water", "Eau intracellulaire", "kg"),
          row("extracellular_water", "Eau extracellulaire", "kg"),
          row("water_ratio", "Ratio d'eau"),
          row("bmi", "IMC"),
          row("waist_hip_ratio", "Taille / hanches"),
          row("basal_metabolism", "Métabolisme", "kcal", "Métabolisme de base"),
          row("metabolic_age", "Âge métabolique", "ans"),
        ],
      },
      limbs("fat", "Gras"),
      limbs("muscle", "Muscle"),
    ],
  },
  tapes: {
    label: "Tours",
    groups: [
      {
        rows: [
          ...TRUNK,
          row("upper_waist", "Taille haute", "cm"),
          WAIST,
          row("lower_waist", "Taille basse", "cm"),
          HIPS,
          ...ARMS,
          ...THIGHS,
          row("left_thigh_min", "Bas de cuisse g.", "cm", "Bas de la cuisse gauche"),
          row("right_thigh_min", "Bas de cuisse d.", "cm", "Bas de la cuisse droite"),
          LEFT_CALF,
          row("right_calf", "Mollet droit", "cm"),
        ],
      },
    ],
  },
  posture: {
    label: "Posture",
    groups: [
      {
        rows: [
          row("posture_score", "Note", "/100", "Note de posture"),
          row("head_forward", "Tête en avant", "cm"),
          row("head_tilt", "Tête penchée", "°"),
          row("left_shoulder", "Épaule gauche", "cm", "Épaule gauche enroulée"),
          row("right_shoulder", "Épaule droite", "cm", "Épaule droite enroulée"),
          row("shoulder_tilt", "Épaules inégales", "°"),
          row("pelvis_forward", "Bassin en avant", "cm"),
          row("left_knee", "Genou gauche", "°"),
          row("right_knee", "Genou droit", "°"),
          row("left_leg", "Jambe gauche", "°", "Axe de la jambe gauche"),
          row("right_leg", "Jambe droite", "°", "Axe de la jambe droite"),
        ],
      },
    ],
  },
};

/** Combien de chiffres ce rapport peut donner à un onglet. */
export const figureCount = (tab: ScanTab) =>
  SCAN_TABS[tab].groups.reduce((sum, group) => sum + group.rows.length, 0);

// ── Les cases ───────────────────────────────────────────────────────────────────

/** De 0, la plus basse des trois valeurs, à 4, la plus haute. */
export type ScanHeat = 0 | 1 | 2 | 3 | 4;
export interface ScanCell {
  scan: BodyScan;
  value: number;
  /** `null` : mesuré sur un short large, la valeur ne se compare pas. */
  heat: ScanHeat | null;
}

const THIGH_FIGURES = new Set<ScanFigure>([
  "left_thigh",
  "right_thigh",
  "left_thigh_min",
  "right_thigh_min",
]);

/** Une ligne du tableau : une case par scan, `null` quand ce rapport ne dit rien. */
export function scanCells(scans: readonly BodyScan[], figure: ScanFigure): Array<ScanCell | null> {
  const values = scans.flatMap(({ figures }) => figures[figure] ?? []);
  const lowest = Math.min(...values);
  const isDressed = (value: number) => THIGH_FIGURES.has(figure) && isLooseShorts(value, lowest);
  const highest = Math.max(...values.filter((value) => !isDressed(value)));
  return scans.map((scan) => {
    const value = scan.figures[figure];
    if (value === undefined) return null;
    if (isDressed(value)) return { scan, value, heat: null };
    const share = highest > lowest ? (value - lowest) / (highest - lowest) : 0;
    return { scan, value, heat: Math.round(share * 4) as ScanHeat };
  });
}

export const formatFigure = (value: number) =>
  value.toLocaleString("fr-FR", { maximumFractionDigits: 3 }).replace("-", "−");

/** « 91 cm », « 83/100 », « 179,2° ». L'unité ne passe jamais seule à la ligne. */
export const figureWithUnit = (value: number, { unit }: Pick<ScanRow, "unit">) =>
  `${formatFigure(value)}${/^\w|%/.test(unit) ? "\u00a0" : ""}${unit}`;

export const scanDate = ({ takenAt }: Pick<BodyScan, "takenAt">) => takenAt.slice(0, 10);

/** L'en-tête d'une colonne : « 1er » et « août ». */
export function scanColumn(scan: Pick<BodyScan, "takenAt">): { day: string; month: string } {
  const date = scanDate(scan);
  return {
    day: writtenDay(date, { day: "numeric" }),
    month: writtenDay(date, { month: "short" }),
  };
}

// ── La preuve, dans le PDF ──────────────────────────────────────────────────────

/** La largeur montrée : assez pour lire le libellé et le chiffre d'un même regard. */
const FRAME_WIDTH = 240;
/** Où commence ce qu'il faut voir : la ligne d'un tableau, ses colonnes de droite, une silhouette, un tour. */
const LEFTS = { row: 10, farColumns: 128, limb: 368, tape: 242 } as const;

/** Certains chiffres ne se comprennent qu'avec le titre de leur colonne ou de leur silhouette, plus haut. */
const TITLE_ABOVE = {
  fat_mass: 21,
  minerals: 43,
  protein: 67,
  arm: 35,
  trunk: 50,
  leg: 87,
} as const;
const titleOf = (figure: ScanFigure) =>
  (/^(fat_mass|minerals|protein)$/.exec(figure)?.[1] ??
    /^(?:fat|muscle)_.*(arm|trunk|leg)$/.exec(figure)?.[1]) as keyof typeof TITLE_ABOVE | undefined;

/** Ce qu'il faut montrer de la page pour que le chiffre se reconnaisse. */
export function proofFrame(figure: ScanFigure, [page, , top, , height]: ScanSpot): PageFrame {
  const around = (left: number, above: number, below: number, width = FRAME_WIDTH) => ({
    left,
    top: top - above,
    width,
    height: above + height + below,
  });
  // La note, en grand en haut à droite, avec son écart juste dessous.
  if (figure.endsWith("_score")) return around(412, 2, 18, 186);
  // Les deux jambes partagent une ligne du tableau.
  if (figure === "left_leg") return around(LEFTS.row, 8, 22);
  if (figure === "right_leg") return around(LEFTS.row, 22, 8);

  const title = titleOf(figure);
  if (title === "arm" || title === "trunk" || title === "leg") {
    return around(LEFTS.limb, TITLE_ABOVE[title], 22);
  }
  // Une ligne de la première page touche ses voisines ; celles des deux autres respirent.
  const margin = page === 1 ? 8 : 11;
  if (title) {
    const left = title === "fat_mass" ? LEFTS.row : LEFTS.farColumns;
    return around(left, TITLE_ABOVE[title], margin);
  }
  return around(page === 3 ? LEFTS.tape : LEFTS.row, margin, margin);
}
