/**
 * Force / volume primitives (domaine pur, zéro React).
 */

export { estimate1RM } from "../../../supabase/functions/_shared/rankEngine.ts";

/**
 * Tonnage d'un set: sets * reps * weight (kg).
 * Retourne 0 si une donnée manque.
 */
export function setTonnage(
  sets: number | null | undefined,
  reps: number | null | undefined,
  weight: number | null | undefined,
): number {
  if (!sets || !reps || !weight) return 0;
  if (sets <= 0 || reps <= 0 || weight <= 0) return 0;
  return sets * reps * weight;
}

/** Une série détaillée (table `exercise_sets`). Le poids peut arriver en string (numeric). */
type DetailedSet = {
  reps?: number | string | null;
  weight?: number | string | null;
  /** H3 : false = série non validée → exclue du tonnage. Absent = comptée (rétro-compat). */
  completed?: boolean | null;
};

/**
 * Tonnage d'un exercice. Si des séries détaillées (`exercise_sets`) existent,
 * on les utilise comme source de vérité ; sinon on retombe sur les colonnes
 * agrégées legacy (sets/reps/weight) de la ligne `exercises`.
 */
function exerciseTonnage(ex: {
  sets?: number | null;
  reps?: number | null;
  weight?: number | null;
  exercise_sets?: DetailedSet[] | null;
}): number {
  const detailed = ex.exercise_sets ?? [];
  if (detailed.length > 0) {
    return detailed.reduce((acc, s) => {
      if (s.completed === false) return acc;
      const reps = Number(s.reps);
      const weight = Number(s.weight);
      if (!Number.isFinite(reps) || !Number.isFinite(weight)) return acc;
      if (reps <= 0 || weight <= 0) return acc;
      return acc + reps * weight;
    }, 0);
  }
  return setTonnage(ex.sets, ex.reps, ex.weight);
}

/**
 * Tonnage cumulé d'une liste d'exercices.
 */
export function workoutTonnage(
  exercises: Array<{
    sets?: number | null;
    reps?: number | null;
    weight?: number | null;
    exercise_sets?: DetailedSet[] | null;
  }>,
): number {
  return exercises.reduce((acc, ex) => acc + exerciseTonnage(ex), 0);
}

/**
 * Formate un tonnage en kg ou tonnes selon la magnitude — virgule décimale française (« 6,3 t »),
 * comme tout le reste de l'app : l'ancien « 6.3 t » détonnait dans une interface en français.
 */
export function formatTonnage(kg: number): string {
  if (kg >= 1000) {
    const tonnes = (kg / 1000).toLocaleString("fr-FR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return `${tonnes} t`;
  }
  return `${Math.round(kg)} kg`;
}

/** Le tonnage en grand chiffre : « 22 t », « 5,1 t », « 640 kg ». Une décimale nulle ne dit rien. */
export function shortTonnage(kg: number): string {
  if (kg < 1000) return `${Math.round(kg)} kg`;
  const digits = kg >= 10_000 ? 0 : 1;
  return `${(kg / 1000).toLocaleString("fr-FR", { maximumFractionDigits: digits })} t`;
}

/** Une série détaillée, vue sous l'angle du temps actif (plutôt que du tonnage). */
type ActiveTimeSet = {
  reps?: number | string | null;
  completed?: boolean | null;
  /** Certains exercices sont enregistrés en durée plutôt qu'en répétitions
   *  (ex. gainage). Si présente et positive, utilisée telle quelle — jamais
   *  de reps inventées pour un exercice chronométré. */
  duration_seconds?: number | null;
};

/**
 * Temps actif estimé d'UNE série (secondes), à partir des répétitions
 * réellement effectuées — jamais du temps de repos. Une série non validée
 * (`completed === false`) ne compte pour aucun temps actif.
 */
function setActiveSeconds(s: ActiveTimeSet, secondsPerRep: number): number {
  if (s.completed === false) return 0;
  const explicitDuration = Number(s.duration_seconds);
  if (Number.isFinite(explicitDuration) && explicitDuration > 0) return explicitDuration;
  const reps = Number(s.reps);
  if (!Number.isFinite(reps) || reps <= 0) return 0;
  return reps * secondsPerRep;
}

/**
 * Temps actif cumulé d'un exercice. Si des séries détaillées existent, on
 * les utilise (source de vérité) ; sinon repli sur les colonnes agrégées
 * legacy (sets × reps), toutes comptées faute de flag `completed` sur ces
 * anciennes lignes.
 */
export function exerciseActiveSeconds(
  ex: {
    sets?: number | null;
    reps?: number | null;
    exercise_sets?: ActiveTimeSet[] | null;
  },
  secondsPerRep: number,
): number {
  const detailed = ex.exercise_sets ?? [];
  if (detailed.length > 0) {
    return detailed.reduce((acc, s) => acc + setActiveSeconds(s, secondsPerRep), 0);
  }
  if (!ex.sets || !ex.reps || ex.sets <= 0 || ex.reps <= 0) return 0;
  return ex.sets * ex.reps * secondsPerRep;
}

/**
 * Temps actif cumulé d'une séance de musculation (secondes) — somme des
 * séries réellement validées, aucun temps de repos ni durée totale de
 * séance. Base du nouveau moteur calorique (voir calories.ts).
 */
export function workoutActiveSeconds(
  exercises: Array<{
    sets?: number | null;
    reps?: number | null;
    exercise_sets?: ActiveTimeSet[] | null;
  }>,
  secondsPerRep: number,
): number {
  return exercises.reduce((acc, ex) => acc + exerciseActiveSeconds(ex, secondsPerRep), 0);
}
