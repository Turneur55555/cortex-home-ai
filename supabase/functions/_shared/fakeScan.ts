// Un faux rapport Visbody, pour les tests : la mise en page est la vraie, tous les chiffres sont inventés.
import { deflateSync } from "node:zlib";
import type { ScanFigure } from "./visbody.ts";

export type Words = readonly [left: number, baseline: number, text: string];

// ── Un PDF écrit comme ceux de Chromium ───────────────────────────────────────

const FIRST_DIGIT = 0x0200;
const hex = (code: number) => code.toString(16).toUpperCase().padStart(4, "0");

/** La police ne connaît que les caractères employés, chacun sous un numéro à elle. */
function fakeFont(texts: readonly string[]) {
  const letters = [...new Set(texts.join(""))].filter((char) => !/\d/.test(char));
  const code = (char: string) =>
    hex(/\d/.test(char) ? FIRST_DIGIT + Number(char) : letters.indexOf(char) + 1);
  const cmap = `/CIDInit /ProcSet findresource begin
begincmap
${letters.length} beginbfchar
${letters.map((char) => `<${code(char)}> <${hex(char.charCodeAt(0))}>`).join("\n")}
endbfchar
1 beginbfrange
<${code("0")}> <${code("9")}> <0030>
endbfrange
endcmap`;
  return { code, cmap };
}

/** L'échelle d'impression de Chromium, puis celle de la page web. */
const SCALE = 0.24 * 2.5;
const PAGE_HEIGHT = 841.92;

const drawn = ([left, baseline, text]: Words, codeOf: (char: string) => string) => {
  const [first, ...rest] = [...text].map(codeOf);
  return `q
2.5 0 0 2.5 0 0 cm
.2 .2 .2 RG .2 .2 .2 rg
BT
/F5 12 Tf
1 0 0 -1 ${left / SCALE} ${baseline / SCALE} Tm
<${first}> Tj
${rest.map((code) => `7 0 Td <${code}> Tj`).join("\n")}
ET
Q`;
};

/** Le PDF de ces pages, chacune faite de mots posés à leur place (en points, depuis le haut). */
export function chromiumPdf(
  pages: ReadonlyArray<readonly Words[]>,
  producer = "Skia/PDF m73",
): Uint8Array<ArrayBuffer> {
  const font = fakeFont(pages.flat().map(([, , text]) => text));
  const parts: Buffer[] = [Buffer.from("%PDF-1.4\n%\xd3\xeb\xe9\xe1\n", "latin1")];
  const object = (id: number, head: string, body?: string) => {
    parts.push(Buffer.from(`${id} 0 obj\n`));
    if (body === undefined) parts.push(Buffer.from(`${head}\nendobj\n`));
    else {
      const packed = deflateSync(Buffer.from(body, "latin1"));
      const dict = `<</Filter /FlateDecode\n/Length ${packed.length}${head}>> stream\n`;
      parts.push(Buffer.from(dict), packed, Buffer.from("\nendstream\nendobj\n"));
    }
  };
  object(1, `<</Creator (Chromium)\n/Producer (${producer})>>`);
  object(2, "<</Type /Font\n/Subtype /Type0\n/Encoding /Identity-H\n/ToUnicode 3 0 R>>");
  object(3, "", font.cmap);
  pages.forEach((words, i) => {
    const [page, content] = [10 + i * 2, 11 + i * 2];
    object(
      page,
      `<</Type /Page\n/Resources <</Font <</F5 2 0 R>>>>\n/MediaBox [0 0 594.95996 ${PAGE_HEIGHT}]\n/Contents ${content} 0 R\n/Parent 4 0 R>>`,
    );
    const drawing = words.map((word) => drawn(word, font.code)).join("\n");
    object(content, "", `.24 0 0 -.24 0 ${PAGE_HEIGHT} cm\n${drawing}`);
  });
  object(4, `<</Type /Pages\n/Count ${pages.length}>>`);
  return new Uint8Array(Buffer.concat(parts));
}

// ── Le rapport ────────────────────────────────────────────────────────────────

export const FAKE_TAKEN_AT = "2030-05-04 09:15:30";

/** Les 53 chiffres du faux rapport, tous différents pour qu'une confusion se voie. */
export const FAKE_FIGURES: Record<ScanFigure, number> = {
  body_score: 71,
  weight: 80.1,
  fat_mass: 15.2,
  lean_mass: 64.9,
  minerals: 4.6,
  muscle_mass: 61.7,
  protein: 12.9,
  body_water: 47.5,
  skeletal_muscle: 37.1,
  body_fat: 19,
  bmi: 25.6,
  waist_hip_ratio: 0.88,
  basal_metabolism: 1801.2,
  metabolic_age: 41,
  visceral_fat: 6,
  intracellular_water: 29.4,
  extracellular_water: 18.1,
  water_ratio: 0.381,
  fat_left_arm: 0.71,
  fat_right_arm: 0.74,
  fat_trunk: 7.35,
  fat_left_leg: 2.01,
  fat_right_leg: 2.07,
  muscle_left_arm: 3.62,
  muscle_right_arm: 3.66,
  muscle_trunk: 28.03,
  muscle_left_leg: 9.41,
  muscle_right_leg: 9.47,
  posture_score: 83,
  head_forward: 1.2,
  head_tilt: -0.6,
  left_shoulder: 2.2,
  right_shoulder: -0.4,
  shoulder_tilt: 3.1,
  pelvis_forward: 3.9,
  left_knee: 182.3,
  right_knee: 184.9,
  left_leg: 172.6,
  right_leg: 173.4,
  neck: 38.9,
  left_arm: 34.1,
  right_arm: 34.6,
  chest: 103.2,
  upper_waist: 86.4,
  waist: 91.3,
  lower_waist: 93.7,
  hips: 101.8,
  left_thigh: 59.2,
  left_thigh_min: 44.3,
  right_thigh: 59.9,
  right_thigh_min: 44.8,
  left_calf: 38.2,
  right_calf: 37.6,
};

const WORDS = {
  fr: {
    titles: [
      "Rapport Composition corporelle",
      "Rapport Evaluation posturale",
      "Rapport de circonférence corporelle",
    ],
    score: "Note",
    overview: ["Poids", "MMC", "Masse musculaire", "Eau Corporelle Totale"],
    gaugesTitle: "Analyse muscle-graisse",
    fatMass: "MGC",
    gauges: {
      skeletal_muscle: ["MMS"],
      body_fat: ["TGC"],
      bmi: ["IMC"],
      waist_hip_ratio: ["RTH"],
      basal_metabolism: ["MB"],
      metabolic_age: ["Âge Métabolique"],
      visceral_fat: ["Niveau de graisse", "viscérale"],
      intracellular_water: ["Eau intracellulaire"],
      extracellular_water: ["Eau extracellulaire"],
      water_ratio: ["Ratio ECW/TBW"],
    },
    segments: { fat: "Masse graisseuse par segment", muscle: "Masse musculaire par segment" },
    postures: {
      head_forward: ["La tête vers l'avant"],
      head_tilt: ["La tête inclinée"],
      left_shoulder: ["Posture des épaules", "arrondies (côté gauche)"],
      right_shoulder: ["Posture des épaules", "arrondies (côté droit)"],
      shoulder_tilt: ["Épaules inégales"],
      pelvis_forward: ["Projection antérieure du", "bassin"],
      left_knee: ["Évaluation du genou gauche"],
      right_knee: ["Évaluation du genou droit"],
    },
    legs: { left_leg: "Jambe gauche :", right_leg: "Jambe droite :" },
    tapes: {
      neck: ["Circonférence du cou"],
      left_arm: ["Bras gauche"],
      right_arm: ["Haut du bras droit"],
      chest: ["Buste"],
      upper_waist: ["Taille haute"],
      waist: ["Taille moyenne"],
      lower_waist: ["Taille basse"],
      hips: ["Hipline"],
      left_thigh: ["Cuisse gauche"],
      left_thigh_min: ["Circonférence minimale", "de la cuisse gauche"],
      right_thigh: ["Circonférence de la", "cuisse droite"],
      right_thigh_min: ["Circonférence minimale", "de la cuisse droite"],
      left_calf: ["Tour de mollet gauche"],
      right_calf: ["Tour de mollet droit"],
    },
  },
  en: {
    titles: ["Body Composition Report", "Posture Analysis Report", "Body Circumference Report"],
    score: "Score",
    overview: ["Weight", "Lean Body Mass", "Muscle Mass", "Body Water"],
    gaugesTitle: "Muscle-Fat Analysis",
    fatMass: "Body Fat Mass",
    gauges: {
      skeletal_muscle: ["SMM"],
      body_fat: ["BFP"],
      bmi: ["BMI"],
      waist_hip_ratio: ["WHR"],
      basal_metabolism: ["Basal Metabolism", "Rate"],
      metabolic_age: ["Metabolic Age"],
      visceral_fat: ["Visceral Fat Level"],
      intracellular_water: ["ICW"],
      extracellular_water: ["ECW"],
      water_ratio: ["ECW/TBW Ratio"],
    },
    segments: { fat: "Segmental Fat Analysis", muscle: "Segmental Lean Analysis" },
    postures: {
      head_forward: ["Forward Head Posture"],
      head_tilt: ["Head tilt"],
      left_shoulder: ["Rounded Shoulders", "Posture(left side)"],
      right_shoulder: ["Rounded Shoulders", "Posture(right side)"],
      shoulder_tilt: ["Uneven Shoulders"],
      pelvis_forward: ["Anterior Pelvic Shift"],
      left_knee: ["Left Knee Evaluation"],
      right_knee: ["Right Knee Evaluation"],
    },
    legs: { left_leg: "Left leg:", right_leg: "Right leg:" },
    tapes: {
      neck: ["Neck circumference"],
      left_arm: ["Left upper arm"],
      right_arm: ["Right upper arm"],
      chest: ["Chest"],
      upper_waist: ["High waist"],
      waist: ["Mid waist"],
      lower_waist: ["Low waist"],
      hips: ["Hips"],
      left_thigh: ["Left thigh"],
      left_thigh_min: ["Minimum circumference", "of left thigh"],
      right_thigh: ["Right thigh"],
      right_thigh_min: ["Minimum circumference", "of right thigh"],
      left_calf: ["Left calf circumference"],
      right_calf: ["Right calf circumference"],
    },
  },
} as const;

/** Un libellé d'une ou deux lignes, centré sur la hauteur de son chiffre. */
const label = (left: number, baseline: number, lines: readonly string[]): Words[] =>
  lines.length === 1
    ? [[left, baseline, lines[0]]]
    : [
        [left, baseline - 6.9, lines[0]],
        [left, baseline + 5.6, lines[1]],
      ];

/** Les trois pages du faux rapport, mot à mot. */
export function fakeScanPages(
  language: keyof typeof WORDS = "fr",
  figures: Record<ScanFigure, number> = FAKE_FIGURES,
): [Words[], Words[], Words[]] {
  const words = WORDS[language];
  const head = (title: string): Words[] => [
    [12.5, 75, title],
    [261, 113, FAKE_TAKEN_AT],
  ];
  const print = (figure: ScanFigure, left: number, baseline: number, decimals = 1): Words => [
    left,
    baseline,
    figures[figure].toFixed(decimals),
  ];
  const [weight, lean, muscle, water] = words.overview;

  const composition: Words[] = [
    ...head(words.titles[0]),
    [503, 96, `${words.score} ${figures.body_score}`],
    [568, 110, "+3"],
    // Le tableau du bas et l'historique redisent le poids : ils ne comptent pas. Écrits d'abord, comme
    // le fait parfois Chromium.
    [15.7, 745, weight],
    [114, 741, "80.1"],
    [253, 741, "74.4"],
    [15.7, 766, words.fatMass],
    [114, 762, "15.2"],
    [15.7, 787, muscle],
    [114, 783, "61.7"],
    [392, 438, weight],
    [392, 458, "78.4"],
    [440, 455, "79.3"],
    [392, 522, muscle],
    [392, 543, "60.2"],
    [15.7, 171.2, weight],
    print("weight", 91.7, 171.2),
    [109.9, 171.2, "[60.7~82.1]"],
    print("fat_mass", 165.2, 171.2),
    [183.4, 171.2, "[8.2~16.4]"],
    [15.7, 188.1, lean],
    [15.7, 199.4, "kg"],
    print("lean_mass", 92.4, 193.1),
    print("minerals", 248.5, 193.1),
    [15.7, 212.5, muscle],
    print("muscle_mass", 92.4, 217.6),
    print("protein", 309, 217.6),
    [15.7, 237, water],
    print("body_water", 92.4, 243.3),
    [12.5, 278.4, words.gaugesTitle],
    [15.7, 315.4, weight],
    [169, 314.7, "80.1"],
    [15.7, 346.7, words.fatMass],
    [168, 346.1, "15.2"],
  ];
  const gauges: Array<[keyof typeof words.gauges, number, number, number?]> = [
    ["skeletal_muscle", 197, 330.4],
    ["body_fat", 172.5, 406.9],
    ["bmi", 199.5, 422.6],
    ["waist_hip_ratio", 157, 438.3, 2],
    ["basal_metabolism", 189.6, 482.8],
    ["metabolic_age", 159.3, 518.5, 0],
    ["visceral_fat", 121, 571.2],
    ["intracellular_water", 195, 655],
    ["extracellular_water", 193, 675.7],
    ["water_ratio", 175.5, 699.1, 3],
  ];
  for (const [figure, left, baseline, decimals] of gauges) {
    composition.push(...label(15.7, baseline, words.gauges[figure]));
    composition.push(print(figure, left, baseline, decimals), [264, baseline, "[1.0~10.0]"]);
  }
  for (const [tissue, top] of [
    ["fat", 153.6],
    ["muscle", 283.5],
  ] as const) {
    composition.push(
      [396.7, top, words.segments[tissue]],
      print(`${tissue}_left_arm`, 414, top + 32.5, 2),
      print(`${tissue}_right_arm`, 536, top + 32.5, 2),
      print(`${tissue}_trunk`, 474, top + 46, 2),
      print(`${tissue}_left_leg`, 453, top + 81.5, 2),
      print(`${tissue}_right_leg`, 499, top + 81.5, 2),
      [412, top + 53, "[0.54~0.73]"],
    );
  }

  const posture: Words[] = [
    ...head(words.titles[1]),
    [503, 92, `${words.score} ${figures.posture_score}`],
    [564, 106, "-2"],
  ];
  const ANGLES = new Set<string>(["head_tilt", "shoulder_tilt", "left_knee", "right_knee"]);
  (Object.keys(words.postures) as Array<keyof typeof words.postures>).forEach((figure, row) => {
    const baseline = 344 + row * 50.2;
    posture.push(...label(18.7, baseline, words.postures[figure]));
    const unit = ANGLES.has(figure) ? "°" : "cm";
    posture.push([164, baseline, `${figures[figure].toFixed(1)}${unit}`]);
    posture.push([224.5, baseline, "Normale"]);
  });
  posture.push([137.3, 741, `${words.legs.left_leg}${figures.left_leg.toFixed(1)}°`]);
  posture.push([139, 756, `${words.legs.right_leg}${figures.right_leg.toFixed(1)}°`]);

  const tapes: Words[] = head(words.titles[2]);
  (Object.keys(words.tapes) as Array<keyof typeof words.tapes>).forEach((figure, row) => {
    const baseline = 197.5 + row * 43.3;
    tapes.push(...label(251.3, baseline, words.tapes[figure]));
    // « Valeur », puis « Dernière mesure » et « Différence ».
    tapes.push(print(figure, 379.3, baseline));
    tapes.push([447, baseline, (figures[figure] - 1.5).toFixed(1)], [539.5, baseline, "1.5"]);
  });
  return [composition, posture, tapes];
}

export const fakeScanPdf = (...args: Parameters<typeof fakeScanPages>) =>
  chromiumPdf(fakeScanPages(...args));
