// Le rapport d'un scanner corporel Visbody : chaque chiffre est pris là où il est imprimé.
//
// Trois pages (composition, posture, tours), en français ou en anglais, toujours dans la même mise en
// page. Un chiffre introuvable, ou trouvé deux fois, manque : il ne se devine pas.
import { readPdfText, type PdfText } from "./pdf-text.ts";

/** Ce que le tableau « Mes scans » sait montrer. Les noms partagés avec `body_tracking` sont les siens. */
export type ScanFigure =
  | "body_score"
  | Column
  | Gauge
  | `${"fat" | "muscle"}_${"left_arm" | "right_arm" | "trunk" | "left_leg" | "right_leg"}`
  | "posture_score"
  | Posture
  | "left_leg"
  | "right_leg"
  | Tape;

/** La boîte d'un chiffre dans le PDF, en points : page, gauche, haut, largeur, hauteur. */
export type ScanSpot = [page: number, left: number, top: number, width: number, height: number];

export interface ScanReport {
  /** L'heure imprimée sur le rapport, celle de l'appareil : « 2030-05-04 09:15:30 ». */
  takenAt: string;
  figures: Partial<Record<ScanFigure, number>>;
  spots: Partial<Record<ScanFigure, ScanSpot>>;
}

/** « Côté gauche » → « cotegauche » : ni accents, ni espaces, ni apostrophes. */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\p{M}\s'’]/gu, "")
    .toLowerCase();

const TITLES = {
  composition: /^(rapportcompositioncorporelle|bodycompositionreport)/,
  posture: /^(rapportevaluationposturale|postureanalysisreport)/,
  tapes: /^(rapportdecirconference|bodycircumferencereport)/,
};

// ── Page 1 : la composition ───────────────────────────────────────────────────

/** Le tableau du haut : la ligne de chaque chiffre, et les bords de sa colonne. */
const OVERVIEW = {
  weight: [/^(poids|weight)$/, 80, 150],
  fat_mass: [/^(poids|weight)$/, 155, 225],
  lean_mass: [/^(mmc|leanbodymass)$/, 80, 150],
  minerals: [/^(mmc|leanbodymass)$/, 230, 290],
  muscle_mass: [/^(massemusculaire|musclemass)$/, 80, 150],
  protein: [/^(massemusculaire|musclemass)$/, 295, 370],
  body_water: [/^(eaucorporelletotale|bodywater)$/, 80, 150],
} satisfies Record<string, readonly [RegExp, number, number]>;
type Column = keyof typeof OVERVIEW;

const GAUGES_TITLE = /^(analysemuscle-graisse|muscle-fatanalysis)$/;
const GAUGES = {
  skeletal_muscle: /^(mms|smm)$/,
  body_fat: /^(tgc|bfp)$/,
  bmi: /^(imc|bmi)$/,
  waist_hip_ratio: /^(rth|whr)$/,
  basal_metabolism: /^(mb|basalmetabolism)$/,
  metabolic_age: /^(agemetabolique|metabolicage)$/,
  visceral_fat: /^(niveaudegraisse|visceralfatlevel)$/,
  intracellular_water: /^(eauintracellulaire|icw)$/,
  extracellular_water: /^(eauextracellulaire|ecw)$/,
  // « Ratio de l'eau extracellulaire » jusqu'au printemps 2026.
  water_ratio: /^(ratioecw\/tbw|ecw\/tbwratio|ratiodeleau)$/,
};
type Gauge = keyof typeof GAUGES;

const SEGMENTS = {
  fat: /^(massegraisseuseparsegment|segmentalfatanalysis)$/,
  muscle: /^(massemusculaireparsegment|segmentalleananalysis)$/,
} as const;
/** La silhouette de chaque bloc : les bords du chiffre, et sa hauteur sous le titre. */
const LIMBS = {
  left_arm: [390, 440, 20, 40],
  right_arm: [525, 600, 20, 40],
  trunk: [460, 495, 20, 60],
  left_leg: [440, 478, 70, 110],
  right_leg: [485, 525, 70, 110],
} as const;

// ── Page 2 : la posture ───────────────────────────────────────────────────────

const POSTURES = {
  head_forward: /teteverslavant|forwardhead/,
  head_tilt: /teteinclinee|headtilt/,
  left_shoulder: /cotegauche|leftside/,
  right_shoulder: /cotedroit|rightside/,
  shoulder_tilt: /epaulesinegales|unevenshoulders/,
  pelvis_forward: /projectionanterieure|anteriorpelvic/,
  left_knee: /genougauche|leftknee/,
  right_knee: /genoudroit|rightknee/,
};
type Posture = keyof typeof POSTURES;
const LEGS = {
  left_leg: /^(jambegauche|leftleg):/,
  right_leg: /^(jambedroite|rightleg):/,
} as const;

// ── Page 3 : les tours ────────────────────────────────────────────────────────

const TAPES = {
  neck: /circonferenceducou|neck/,
  left_arm: /brasgauche|leftupperarm/,
  right_arm: /brasdroit|rightupperarm/,
  chest: /buste|chest/,
  upper_waist: /taillehaute|highwaist/,
  waist: /taillemoyenne|midwaist/,
  lower_waist: /taillebasse|lowwaist/,
  hips: /hipline|hips/,
  left_thigh: /^(cuissegauche|leftthigh)/,
  left_thigh_min: /minim.*(cuissegauche|leftthigh)/,
  right_thigh: /^(circonferencedelacuissedroite|rightthigh)/,
  right_thigh_min: /minim.*(cuissedroite|rightthigh)/,
  left_calf: /molletgauche|leftcalf/,
  right_calf: /molletdroit|rightcalf/,
};
type Tape = keyof typeof TAPES;

// ── Lecture ───────────────────────────────────────────────────────────────────

const NUMBER = /^[+-]?\d+(\.\d+)?$/;
const keysOf = <K extends string>(record: Record<K, unknown>) => Object.keys(record) as K[];
/** Le seul, ou rien. */
const only = <T>(found: T[]): T | undefined => (found.length === 1 ? found[0] : undefined);

/** Ce que dit un rapport Visbody ; `null` si ce texte n'en est pas un. */
export function readScanText(texts: readonly PdfText[]): ScanReport | null {
  const pageTitled = (title: RegExp) => {
    const page = texts.find(({ text }) => title.test(plain(text)))?.page;
    return texts.filter((text) => text.page === page);
  };
  const composition = pageTitled(TITLES.composition);
  const posture = pageTitled(TITLES.posture);
  const tapes = pageTitled(TITLES.tapes);
  const takenAt = [...composition, ...posture, ...tapes].find(({ text }) =>
    /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(text),
  )?.text;
  if (!takenAt) return null;

  const figures: ScanReport["figures"] = {};
  const spots: ScanReport["spots"] = {};
  const keep = (figure: ScanFigure, cell: PdfText | undefined) => {
    const value = cell && /[+-]?\d+(\.\d+)?(?=\D*$)/.exec(cell.text);
    if (!value) return;
    figures[figure] = Number(value[0]);
    const box = [cell.left, cell.baseline - cell.size * 0.8, cell.width, cell.size];
    spots[figure] = [cell.page, ...box.map((side) => Math.round(side * 10) / 10)] as ScanSpot;
  };
  const score = (page: PdfText[]) => page.find(({ text }) => /^(Note|Score) \d+$/.test(text));
  /** Le plus haut des libellés : les tableaux ne sont pas écrits dans l'ordre de lecture. */
  const labelled = (label: RegExp, below = 0) =>
    composition
      .filter(({ text, baseline }) => baseline > below && label.test(plain(text)))
      .sort((a, b) => a.baseline - b.baseline)[0];
  /** Le libellé à gauche d'un chiffre, parfois sur deux lignes. */
  const nameOf = (page: PdfText[], cell: PdfText, from: number, to: number) =>
    plain(
      page
        .filter(
          ({ left, baseline }) =>
            left >= from && left < to && Math.abs(baseline - cell.baseline) <= 9,
        )
        .sort((a, b) => a.baseline - b.baseline || a.left - b.left)
        .map(({ text }) => text)
        .join(""),
    );

  // La composition : un tableau, des jauges, deux silhouettes.
  keep("body_score", score(composition));
  for (const figure of keysOf(OVERVIEW)) {
    const [label, from, to] = OVERVIEW[figure];
    const row = labelled(label, 140);
    if (!row) continue;
    const cells = composition.filter(({ text, left, baseline }) => {
      const drop = baseline - row.baseline;
      // Le chiffre est centré sur sa ligne, dont le libellé peut en prendre deux.
      return NUMBER.test(text) && left >= from && left <= to && drop >= -3 && drop <= 9;
    });
    keep(figure, only(cells));
  }
  const gaugesFrom = labelled(GAUGES_TITLE)?.baseline ?? Infinity;
  for (const figure of keysOf(GAUGES)) {
    const row = labelled(GAUGES[figure], gaugesFrom);
    if (!row) continue;
    const cells = composition.filter(
      ({ text, left, baseline }) =>
        NUMBER.test(text) && left >= 100 && left <= 250 && Math.abs(baseline - row.baseline) <= 9,
    );
    keep(figure, only(cells));
  }
  for (const tissue of keysOf(SEGMENTS)) {
    const title = labelled(SEGMENTS[tissue]);
    if (!title) continue;
    for (const limb of keysOf(LIMBS)) {
      const [from, to, top, bottom] = LIMBS[limb];
      const cells = composition.filter(({ text, left, baseline }) => {
        const drop = baseline - title.baseline;
        return NUMBER.test(text) && left > from && left < to && drop > top && drop < bottom;
      });
      keep(`${tissue}_${limb}`, only(cells));
    }
  }

  // La posture : des écarts en centimètres ou en degrés, puis l'axe de chaque jambe.
  keep("posture_score", score(posture));
  for (const cell of posture) {
    if (!/^-?\d+(\.\d+)?(cm|°)$/.test(cell.text) || cell.left < 118 || cell.left >= 215) continue;
    const name = nameOf(posture, cell, 0, 118);
    const figure = keysOf(POSTURES).find((key) => POSTURES[key].test(name));
    if (figure) keep(figure, cell);
  }
  for (const figure of keysOf(LEGS)) {
    keep(figure, only(posture.filter(({ text }) => LEGS[figure].test(plain(text)))));
  }

  // Les tours : la colonne « Valeur ». Celle d'à côté redonne la fois d'avant.
  for (const cell of tapes) {
    if (!NUMBER.test(cell.text) || cell.left < 370 || cell.left >= 400) continue;
    const name = nameOf(tapes, cell, 245, 370);
    const figure = keysOf(TAPES).find((key) => TAPES[key].test(name));
    if (figure) keep(figure, cell);
  }

  return Object.keys(figures).length > 0 ? { takenAt, figures, spots } : null;
}

/** Lit un PDF ; `null` s'il ne vient pas d'un scanner Visbody, ou si sa forme a changé. */
export async function readScan(bytes: Uint8Array<ArrayBuffer>): Promise<ScanReport | null> {
  try {
    return readScanText(await readPdfText(bytes));
  } catch (error) {
    console.error("[visbody] PDF de Chromium illisible", error);
    return null;
  }
}

// ── Ce que l'app en garde ─────────────────────────────────────────────────────

/**
 * Les mesures que la page Corps suit aussi. Le gras n'en est pas : le scanner et la balance ne trouvent
 * pas le même, et la courbe sauterait d'un appareil à l'autre. Il se lit dans « Mes scans ».
 */
const TRACKED = [
  "weight",
  "muscle_mass",
  "neck",
  "chest",
  "waist",
  "hips",
  "left_arm",
  "right_arm",
  "left_thigh",
  "right_thigh",
] as const;

/** « 2027-01-02 … » → « 2 janvier 2027 ». */
export const scanDay = (takenAt: string) =>
  new Date(`${takenAt.slice(0, 10)}T12:00:00Z`)
    .toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    })
    .replace(/^1 /, "1er ");

const french = (value: number) => String(value).replace(".", ",");

/** La même réponse qu'une analyse par l'IA, à ranger par `deposit_document_analysis`. */
export function scanAnalysis({ takenAt, figures, spots }: ScanReport) {
  const { weight, body_fat, muscle_mass, posture_score } = figures;
  const count = Object.keys(figures).length;
  const main = [
    weight !== undefined && `${french(weight)} kg`,
    body_fat !== undefined && `${french(body_fat)} % de gras`,
    muscle_mass !== undefined && `${french(muscle_mass)} kg de muscle`,
    posture_score !== undefined && `posture ${posture_score} sur 100`,
  ].filter(Boolean);
  const measures = TRACKED.flatMap((figure) =>
    figures[figure] === undefined ? [] : [[figure, figures[figure]] as const],
  );
  return {
    summary:
      `Scan du ${scanDay(takenAt)}, ${count} chiffre${count > 1 ? "s lus" : " lu"}` +
      (main.length > 0 ? ` : ${main.join(", ")}.` : "."),
    key_insights: [] as string[],
    alerts: [] as string[],
    detected_modules: ["body"],
    modules: {
      scan: [{ taken_at: takenAt, figures, spots }],
      body: [{ date: takenAt.slice(0, 10), ...Object.fromEntries(measures) }],
    },
  };
}
