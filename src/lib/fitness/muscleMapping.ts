import { libraryWork } from "./exerciseLibrary";

export type MuscleId =
  | "pectoraux"
  | "dos"
  | "epaules"
  | "biceps"
  | "triceps"
  | "abdos"
  | "obliques"
  | "quadriceps"
  | "ischio"
  | "fessiers"
  | "mollets"
  | "trapeze"
  | "avant-bras"
  | "lombaires";

export const MUSCLE_META: Record<MuscleId, { label: string; recoveryHours: number }> = {
  pectoraux: { label: "Pectoraux", recoveryHours: 72 },
  dos: { label: "Dos", recoveryHours: 72 },
  epaules: { label: "Épaules", recoveryHours: 72 },
  biceps: { label: "Biceps", recoveryHours: 48 },
  triceps: { label: "Triceps", recoveryHours: 48 },
  abdos: { label: "Abdominaux", recoveryHours: 48 },
  obliques: { label: "Obliques", recoveryHours: 48 },
  quadriceps: { label: "Quadriceps", recoveryHours: 72 },
  ischio: { label: "Ischio-jambiers", recoveryHours: 72 },
  fessiers: { label: "Fessiers", recoveryHours: 72 },
  mollets: { label: "Mollets", recoveryHours: 48 },
  trapeze: { label: "Trapèzes", recoveryHours: 72 },
  "avant-bras": { label: "Avant-bras", recoveryHours: 48 },
  lombaires: { label: "Lombaires", recoveryHours: 72 },
};

// Patterns écrits avec leurs accents pour rester lisibles (vocabulaire
// d'exercices en français) : ils sont compilés en regex désaccentuées par
// compileRules() ci-dessous, pour matcher exerciseToMuscles() qui compare
// toujours un nom d'exercice désaccentué. Ne JAMAIS construire ces patterns
// en `RegExp` directement (littéral `/développé/i`) — un accent littéral ne
// matchera plus jamais rien une fois comparé à une chaîne désaccentuée.
const EXERCISE_TO_MUSCLES: Array<{ pattern: string; muscles: MuscleId[] }> = [
  // L'élan arrière des épaules (« reverse butterfly ») n'est pas un écarté de pectoraux, et un « y raise »
  // sur banc incliné n'est pas un développé.
  { pattern: "reverse.?(butterfly|fly)|\\by.?raise", muscles: ["epaules", "trapeze"] },

  // Pectoraux
  // Les dips se font buste penché, comme dans la bibliothèque et sur la carte joueur ; sur un banc, ou nommés
  // « triceps », ce sont les bras qui mènent.
  {
    pattern: "dips?.*(triceps?|banc|bench)|(triceps?|bench).*dips?",
    muscles: ["triceps", "epaules", "pectoraux"],
  },
  {
    pattern: "bench press|développé.?couché|pompes?|push.?up|dips?|écarté|butterfly|chest",
    muscles: ["pectoraux", "triceps", "epaules"],
  },
  { pattern: "développé.?incliné|incline", muscles: ["pectoraux", "epaules", "triceps"] },
  { pattern: "développé.?décliné|decline", muscles: ["pectoraux", "triceps"] },

  // Dos
  {
    pattern: "tirage|rowing|row|pull.?down|lat.?pull|traction|chin.?up|pull.?up",
    muscles: ["dos", "biceps"],
  },
  { pattern: "pull.?over", muscles: ["dos"] },
  // Jambes tendues : l'arrière des cuisses mène, le dos stabilise.
  {
    pattern: "romanian|roumain|\\brdl\\b|jambes?.?tendues?",
    muscles: ["ischio", "fessiers", "lombaires"],
  },
  { pattern: "deadlift|soulevé.?de.?terre", muscles: ["dos", "lombaires", "fessiers", "ischio"] },

  // Épaules
  {
    pattern: "développé.?militaire|overhead.?press|shoulder.?press|push.?press|press.?épaule",
    muscles: ["epaules", "triceps"],
  },
  { pattern: "élévation.?latérale|lateral.?raise", muscles: ["epaules"] },
  { pattern: "élévation.?frontale|front.?raise", muscles: ["epaules"] },
  { pattern: "oiseau|face.?pull|rear.?delt", muscles: ["epaules", "trapeze"] },
  { pattern: "shrug|haussement", muscles: ["trapeze"] },
  // Avant « rotation » (obliques) : la coiffe des rotateurs n'est pas un exercice d'abdominaux.
  { pattern: "rotation.*épaule|rotation.?(interne|externe)", muscles: ["epaules"] },

  // Bras — les curls qui ne sont pas des biceps d'abord : la première règle qui répond l'emporte.
  { pattern: "wrist|poignet|avant.?bras|forearm", muscles: ["avant-bras"] },
  { pattern: "leg.?curl", muscles: ["ischio"] },
  { pattern: "curl|bicep|boucle", muscles: ["biceps", "avant-bras"] },
  {
    pattern: "extension.*triceps?|push.?down|skull.?crush|kick.?back",
    muscles: ["triceps"],
  },

  // Porter une charge en marchant : la prise et les trapèzes lâchent les premiers.
  { pattern: "farmer|carry", muscles: ["avant-bras", "trapeze", "fessiers"] },

  // Jambes
  // La chaise contre un mur, pas la chaise romaine (relevés de jambes).
  { pattern: "chaise(?!.?romaine)|wall.?sit", muscles: ["quadriceps"] },
  {
    pattern: "squat|presse.?cuisse|leg.?press|fente|lunge|hack",
    muscles: ["quadriceps", "fessiers"],
  },
  { pattern: "leg.?extension|extension.?jambe", muscles: ["quadriceps"] },
  { pattern: "ischio|hamstring", muscles: ["ischio"] },
  { pattern: "hip.?thrust|pont.?fessier|glute", muscles: ["fessiers"] },
  { pattern: "mollet|calf|raise.*mollet", muscles: ["mollets"] },

  // Abdos
  { pattern: "crunch|abdo|planche|plank|sit.?up|gainage|ab.?wheel", muscles: ["abdos"] },
  { pattern: "oblique|rotation|russian.?twist|wood.?chop", muscles: ["obliques", "abdos"] },

  // Lombaires
  {
    pattern: "extension.?lombaire|back.?extension|hyperextension|good.?morning",
    muscles: ["lombaires"],
  },

  // Cardio — on ne mappe pas, pas de muscle spécifique
];

function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

const COMPILED_RULES: Array<{ regex: RegExp; muscles: MuscleId[] }> = EXERCISE_TO_MUSCLES.map(
  (rule) => ({ regex: new RegExp(stripDiacritics(rule.pattern), "i"), muscles: rule.muscles }),
);

export function exerciseToMuscles(exerciseName: string): MuscleId[] {
  const work = libraryWork(exerciseName);
  if (work) return [...work.primary, ...work.secondary];

  const name = stripDiacritics(exerciseName.toLowerCase()).replace(/\s+/g, " ");

  for (const rule of COMPILED_RULES) {
    if (rule.regex.test(name)) return rule.muscles;
  }
  return [];
}

const CATALOG_GROUP: Record<MuscleId, string> = {
  pectoraux: "Pectoraux",
  dos: "Dos",
  lombaires: "Dos",
  epaules: "Épaules",
  trapeze: "Épaules",
  biceps: "Biceps",
  triceps: "Triceps",
  "avant-bras": "Avant-bras",
  abdos: "Abdominaux",
  obliques: "Abdominaux",
  quadriceps: "Jambes",
  ischio: "Jambes",
  fessiers: "Fessiers",
  mollets: "Mollets",
};

/** Groupe du catalogue (`CATALOG_GROUPS`) d'un exercice, d'après son nom ; `null` si rien ne le dit. */
export function catalogGroupOf(exerciseName: string): string | null {
  const [main] = exerciseToMuscles(exerciseName);
  return main ? CATALOG_GROUP[main] : null;
}
