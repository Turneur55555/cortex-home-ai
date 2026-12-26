// ============================================================
// Profil d'entraînement Sensei (musculation) — domaine pur, zéro React.
//
// Remplace les questions « Quel est ton niveau ? » / « Quel est ton objectif ? » : le profil est
// déduit de TOUT l'historique (voir useSenseiTrainingHistory.ts), puis transmis tel quel à l'edge
// `coach-workout` par StrengthWorkoutEngine.
//
// - Aucun seuil binaire « assez / pas assez de séances » : chaque signal se dégrade seul (une seule
//   séance suivie → tendance « nouveau », trop peu de muscles comparables → tous « équilibre »).
// - Séances antérieures au set-by-set (avant le 13/06/2026) : repli sur les colonnes résumé
//   exercises.reps/weight/sets.
// - Aucun ressenti d'effort : seulement ce qui a été réellement soulevé.
// - Un exercice est identifié par `identityKey` (exercise_reference_id, à défaut nom normalisé) ; les
//   sorties sont toujours de VRAIS noms. Seule exception : « jamais pratiqué » compare des noms,
//   EXERCISE_CATALOG n'ayant aucun identifiant.
// ============================================================

import { normalize, EXERCISE_CATALOG } from "@/lib/fitness/exerciseCatalog";
import { exerciseToMuscles, MUSCLE_META, type MuscleId } from "@/lib/fitness/muscleMapping";
import { identityKey } from "@/lib/fitness/recentExercises";
import { heldSeconds, type Effort } from "@/lib/fitness/timedSets";
import { groupBy } from "@/lib/groupBy";

type AutoLevel = "débutant" | "intermédiaire" | "avancé";
type AutoGoal = "hypertrophie" | "force" | "endurance" | "perte de poids";
type ExerciseTrend = "progression" | "stagnation" | "regression" | "nouveau";
type ExercisePace = "rapide" | "normale";
type MuscleTrainingStatus = "neglige" | "sous-entraine" | "equilibre" | "surentraine";
type FatigueLevel = "faible" | "modérée" | "élevée";

interface AutoProfileSet extends Effort {
  weight: number | null;
  completed?: boolean | null;
  rest_seconds?: number | null;
}

interface AutoProfileExercise {
  name: string;
  exercise_sets?: AutoProfileSet[] | null;
  /** Colonnes résumé (pré set-by-set) — repli uniquement si `exercise_sets`
   *  est vide, voir en-tête de fichier. */
  reps?: number | null;
  weight?: number | null;
  sets?: number | null;
  /** Étape 4.6b : identité par exercise_reference_id en priorité (voir
   *  identityKey, en-tête de fichier) — additif, optionnel. */
  exercise_reference_id?: string | null;
}

export interface AutoProfileWorkout {
  date: string; // YYYY-MM-DD
  discipline?: string | null;
  duration_minutes?: number | null;
  exercises?: AutoProfileExercise[] | null;
}

/** Progression d'un exercice suivi individuellement (pas une moyenne
 *  globale) — voir en-tête de fichier. */
interface ExerciseProgress {
  name: string;
  muscles: MuscleId[];
  trend: ExerciseTrend;
  /** Uniquement renseigné si trend === "progression". */
  pace?: ExercisePace;
  /** Uniquement renseigné si trend === "stagnation". */
  stagnantWeeks?: number;
  sessionsTracked: number;
  lastWeight: number;
  personalRecord: number;
  /** Charge de départ concrète pour la prochaine séance — calculée depuis
   *  l'historique réel (jamais une valeur générique quand une donnée
   *  historique existe), voir computeSuggestedWeight(). */
  suggestedWeight: number;
  /** Nombre de séries suggéré, moyenne arrondie des séances suivies. */
  suggestedSets: number;
}

/** Exercice jamais pratiqué par l'utilisateur mais issu du catalogue —
 *  candidat pour combler un manque (muscle négligé/sous-entraîné). */
interface NeverDoneExercise {
  name: string;
  muscles: MuscleId[];
}

/** Volume hebdomadaire moyen (tonnage) par groupe musculaire, sur les
 *  semaines réellement entraînées, avec statut RELATIF aux propres
 *  muscles de l'utilisateur (pas de comparaison inter-utilisateurs). */
interface MuscleVolumeEntry {
  muscle: MuscleId;
  weeklyVolume: number;
  status: MuscleTrainingStatus;
}

/** Résumé d'une séance récente — sert uniquement à éviter que Sensei
 *  reprenne quasiment la même séance à chaque génération. */
interface RecentSession {
  date: string;
  exerciseNames: string[];
  avgReps: number;
}

/** Parmi les exercices qui ciblent EXACTEMENT les mêmes muscles (une
 *  "famille" au sens le plus fiable qu'on puisse déduire sans référentiel
 *  externe de variantes), celui qui donne le meilleur résultat actuellement
 *  (progression > stagnation > régression), et les alternatives testées. */
interface BestVariantGroup {
  muscles: MuscleId[];
  bestExercise: string;
  alternatives: string[];
}

interface FatigueAssessment {
  level: FatigueLevel;
  /** Raisons factuelles courtes, directement affichables — jamais de texte
   *  générique, uniquement ce qui a réellement contribué au score. */
  reasons: string[];
}

export interface SenseiAutoProfile {
  level: AutoLevel;
  goal: AutoGoal;
  /** Nombre de séances musculation réellement prises en compte — permet à
   *  l'appelant de nuancer la confiance de l'estimation. */
  sessionsConsidered: number;
  weeklyFrequency: number;
  /** null si aucune séance musculation n'a de duration_minutes renseignée. */
  avgSessionDurationMinutes: number | null;
  /** null si aucune série n'a de rest_seconds renseigné (donnée optionnelle). */
  avgRestSeconds: number | null;
  /** Volume hebdomadaire total (tous muscles) observé dans les semaines qui
   *  ont précédé un nouveau record personnel chez cet utilisateur — null s'il n'y a
   *  pas assez de records datés pour dégager une tendance fiable. */
  optimalWeeklyVolume: number | null;
  /** Nombre de blocs de progression déjà vécus (≥3 semaines consécutives de
   *  hausse de tonnage), tous muscles confondus. */
  progressionCyclesCompleted: number;
  mostTrainedMuscles: MuscleId[];
  /** Muscles négligés ou sous-entraînés (les 0 priment) — borné à 3. */
  leastTrainedMuscles: MuscleId[];
  /** Muscles proportionnellement surentraînés vs les autres — borné à 3. */
  overTrainedMuscles: MuscleId[];
  /** Triés par nombre de séances suivies décroissant, borné à 8 entrées. */
  exerciseProgress: ExerciseProgress[];
  /** Candidats du catalogue jamais pratiqués, triés pour prioriser les
   *  muscles négligés/sous-entraînés — borné à 12 (non filtré par la
   *  sélection de muscles de la séance en cours, voir MuscleQuestionField). */
  neverDoneExercises: NeverDoneExercise[];
  /** Dernières séances (3 max, la plus récente en premier) — pour que
   *  Sensei varie la programmation plutôt que répéter la même. */
  recentSessions: RecentSession[];

  // ---- Mémoire à long terme (recalculée à chaque appel depuis TOUT
  // l'historique — pas un état stocké séparément qui pourrait diverger,
  // voir en-tête de fichier : "apprendre" = analyser plus de données au fil
  // du temps, pas maintenir une mémoire mutable indépendante). ----
  /** Exercices en progression la plus rapide (borné à 3). */
  bestProgressingExercises: string[];
  /** Exercices en stagnation depuis longtemps (≥4 semaines, borné à 3). */
  chronicStagnationExercises: string[];
  /** Exercices pratiqués régulièrement par le passé (≥3 séances) puis
   *  abandonnés depuis longtemps (borné à 3). */
  abandonedExercises: string[];
  /** Groupes de variantes (même muscles exacts) où une nettement meilleure
   *  qu'une autre a émergé — borné à 3 groupes. */
  bestVariants: BestVariantGroup[];

  /** Fatigue systémique estimée (volume/fréquence/régressions récentes) —
   *  complémentaire de la récupération par muscle déjà calculée ailleurs
   *  (recovery map, voir buildMuscuSenseiContext) : ce champ ne duplique
   *  jamais cette dernière, il capture un signal global, pas par muscle. */
  fatigue: FatigueAssessment;
  /** Muscles à prioriser progressivement (volume et/ou progression plus
   *  faibles que les autres) — signal plus riche que leastTrainedMuscles
   *  (qui reste un simple fait de volume), borné à 4. */
  weakPoints: MuscleId[];
}

const EMPTY_PROFILE: Omit<SenseiAutoProfile, "sessionsConsidered"> = {
  level: "intermédiaire",
  goal: "hypertrophie",
  weeklyFrequency: 0,
  avgSessionDurationMinutes: null,
  avgRestSeconds: null,
  optimalWeeklyVolume: null,
  progressionCyclesCompleted: 0,
  mostTrainedMuscles: [],
  leastTrainedMuscles: [],
  overTrainedMuscles: [],
  exerciseProgress: [],
  neverDoneExercises: [],
  recentSessions: [],
  bestProgressingExercises: [],
  chronicStagnationExercises: [],
  abandonedExercises: [],
  bestVariants: [],
  fatigue: { level: "faible", reasons: [] },
  weakPoints: [],
};

const MAX_TRACKED_EXERCISES = 8;
const MAX_NEVER_DONE = 12;
const MAX_RECENT_SESSIONS = 3;
const MAX_MEMORY_ITEMS = 3;
const MAX_BEST_VARIANT_GROUPS = 3;
const MAX_WEAK_POINTS = 4;
const ALL_MUSCLES = Object.keys(MUSCLE_META) as MuscleId[];

// Un exercice est en "stagnation chronique" au-delà de ce nombre de
// semaines sans vraie hausse — au-delà d'une simple stagnation ponctuelle.
const CHRONIC_STAGNATION_WEEKS = 4;
// Un exercice pratiqué régulièrement (≥3 séances) puis absent depuis ce
// nombre de semaines est considéré "abandonné".
const ABANDONED_GAP_WEEKS = 6;

// Un mouvement de charge est considéré significatif au-delà de ce seuil ;
// en-deçà, c'est du bruit de mesure (arrondis de poids, variation de forme).
const TREND_NOISE_BAND = 0.02;
// Rythme hebdomadaire de hausse à partir duquel une progression est "rapide".
const FAST_PACE_WEEKLY_RATE = 0.015;
// Statut musculaire relatif : un muscle est "sous-entraîné"/"surentraîné" à
// partir de cet écart avec la médiane des AUTRES muscles réellement
// travaillés par CET utilisateur (jamais de comparaison inter-utilisateurs).
const UNDER_TRAINED_RATIO = 0.5;
const OVER_TRAINED_RATIO = 1.6;
const MIN_TRAINED_MUSCLES_FOR_STATUS = 3;

/** Semaine ISO-ish simplifiée (année + n° de semaine depuis le 1er janvier). */
function weekKey(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  const firstJan = new Date(d.getFullYear(), 0, 1);
  const days = Math.floor((d.getTime() - firstJan.getTime()) / 86_400_000);
  const week = Math.floor((days + firstJan.getDay()) / 7);
  // Zero-pad : un historique complet dépasse largement la semaine 9 (jusqu'à
  // ~53/an) — sans padding, un tri lexical ("2026-W10" < "2026-W2") casserait
  // l'ordre chronologique utilisé par progressionCyclesCompleted et la
  // tendance de tonnage récente/ancienne.
  return `${d.getFullYear()}-W${String(week).padStart(2, "0")}`;
}

function average(values: number[]): number {
  return values.length > 0 ? values.reduce((acc, v) => acc + v, 0) / values.length : 0;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function round(value: number, decimals = 0): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function daysBetween(a: string, b: string): number {
  return Math.abs(new Date(b).getTime() - new Date(a).getTime()) / 86_400_000;
}

/** Un exercice réellement travaillé lors d'une séance. */
interface Performance {
  key: string;
  name: string;
  date: string;
  week: string;
  muscles: MuscleId[];
  sets: Array<{ reps: number; weight: number; rest: number; held: boolean }>;
  tonnage: number;
  topWeight: number;
}

function readPerformance(date: string, ex: AutoProfileExercise): Performance {
  const detailed = (ex.exercise_sets ?? []).filter(
    (s) => s.completed !== false && s.reps != null && s.reps > 0,
  );
  const summary = { reps: ex.reps, weight: ex.weight ?? null };
  const sets = (
    detailed.length > 0
      ? detailed
      : ex.reps != null && ex.reps > 0
        ? Array<AutoProfileSet>(Math.max(1, ex.sets ?? 1)).fill({ ...summary, reps: ex.reps })
        : []
  ).map((s) => ({
    reps: s.reps!,
    weight: s.weight ?? 0,
    rest: s.rest_seconds ?? 0,
    held: heldSeconds(s) !== null,
  }));
  const loaded = sets.filter((s) => s.weight > 0);
  return {
    key: identityKey(ex),
    name: ex.name.trim(),
    date,
    week: weekKey(date),
    muscles: exerciseToMuscles(ex.name),
    sets,
    tonnage: loaded.reduce((sum, s) => sum + s.weight * s.reps, 0),
    topWeight: Math.max(0, ...loaded.map((s) => s.weight)),
  };
}

/** Une série au temps vaut une répétition (`timedSets.ts`) : dans la moyenne, elle ferait passer un
 *  programme en 3 × 10 pour de la force. */
const averageReps = (sets: Performance["sets"]) =>
  average(sets.filter((s) => !s.held).map((s) => s.reps));

type TrendResult = Pick<ExerciseProgress, "trend" | "pace" | "stagnantWeeks"> & {
  /** Rythme de progression en %/semaine — classe les progressions les plus rapides. */
  weeklyRate?: number;
};

/** Tendance récente d'un exercice : compare une fenêtre RÉCENTE à la fenêtre
 *  qui la précède immédiatement (pas premier-vs-dernier sur tout
 *  l'historique) — plus fiable avec un historique long où une charge
 *  ancienne ne doit pas dicter le diagnostic d'aujourd'hui. */
function computeExerciseTrend(entries: ReadonlyArray<Performance>): TrendResult {
  if (entries.length < 2) return { trend: "nouveau" };

  const windowSize = Math.min(3, Math.floor(entries.length / 2));
  const recent = entries.slice(-windowSize);
  const prior = entries.slice(-windowSize * 2, -windowSize);
  const priorAvg = average(prior.map((e) => e.topWeight));
  const delta = (average(recent.map((e) => e.topWeight)) - priorAvg) / priorAvg;
  const lastDate = entries[entries.length - 1].date;

  if (delta > TREND_NOISE_BAND) {
    const weeklyRate = delta / Math.max(1, daysBetween(prior[0].date, lastDate) / 7);
    return {
      trend: "progression",
      pace: weeklyRate >= FAST_PACE_WEEKLY_RATE ? "rapide" : "normale",
      weeklyRate,
    };
  }
  if (delta < -TREND_NOISE_BAND) return { trend: "regression" };

  // Stagnation : nombre de semaines depuis la dernière vraie hausse (>2%).
  const jumps = entries.filter((e, i) => {
    const previous = entries[i - 1]?.topWeight;
    return previous && (e.topWeight - previous) / previous > TREND_NOISE_BAND;
  });
  const lastJump = jumps.at(-1) ?? entries[0];
  return {
    trend: "stagnation",
    stagnantWeeks: Math.round(daysBetween(lastJump.date, lastDate) / 7),
  };
}

/** Charge de départ concrète pour la prochaine séance : jamais une valeur
 *  générique quand un historique existe. Légère hausse en progression
 *  (davantage si rapide), léger deload après 3+ semaines de stagnation
 *  franche, charge stable sinon (régression : on ne pousse pas plus bas
 *  automatiquement, à l'IA/l'utilisateur de réévaluer). */
function computeSuggestedWeight(lastWeight: number, trend: TrendResult): number {
  if (trend.trend === "progression") {
    const bump = trend.pace === "rapide" ? 0.05 : 0.025;
    return Math.max(lastWeight + 1, round(lastWeight * (1 + bump)));
  }
  if (trend.trend === "stagnation" && (trend.stagnantWeeks ?? 0) >= 3) {
    return round(lastWeight * 0.95);
  }
  return lastWeight;
}

interface TrackedExercise {
  progress: ExerciseProgress;
  weeklyRate: number;
  lastDate: string;
}

/** Progression de chaque exercice chargé, du plus suivi au moins suivi. */
function trackExercises(performances: readonly Performance[]): TrackedExercise[] {
  const loaded = performances.filter((p) => p.topWeight > 0);
  return [...groupBy(loaded, (p) => p.key).values()]
    .map((entries) => {
      const { weeklyRate = 0, ...trend } = computeExerciseTrend(entries);
      const last = entries[entries.length - 1];
      const suggestedSets = Math.round(average(entries.map((e) => e.sets.length)));
      return {
        progress: {
          name: entries[0].name,
          muscles: exerciseToMuscles(entries[0].name),
          ...trend,
          sessionsTracked: entries.length,
          lastWeight: last.topWeight,
          personalRecord: Math.max(...entries.map((e) => e.topWeight)),
          suggestedWeight: computeSuggestedWeight(last.topWeight, trend),
          suggestedSets: Math.max(1, Math.min(6, suggestedSets)),
        },
        weeklyRate,
        lastDate: last.date,
      };
    })
    .sort((a, b) => b.progress.sessionsTracked - a.progress.sessionsTracked);
}

/** Les `limit` premiers noms, classés par `score` décroissant. */
const topNames = (
  tracked: readonly TrackedExercise[],
  score: (e: TrackedExercise) => number,
  limit = MAX_MEMORY_ITEMS,
) =>
  [...tracked]
    .sort((a, b) => score(b) - score(a))
    .slice(0, limit)
    .map((e) => e.progress.name);

const TREND_RANK: Record<ExerciseTrend, number> = {
  progression: 3,
  stagnation: 2,
  nouveau: 1,
  regression: 0,
};

/** Exercices ciblant EXACTEMENT les mêmes muscles (seul regroupement fiable sans référentiel
 *  externe) : lequel donne le meilleur résultat actuellement. */
function compareVariants(exercises: readonly ExerciseProgress[]): BestVariantGroup[] {
  const targeted = exercises.filter((e) => e.muscles.length > 0);
  return [...groupBy(targeted, (e) => [...e.muscles].sort().join(",")).values()]
    .filter((group) => group.length >= 2)
    .slice(0, MAX_BEST_VARIANT_GROUPS)
    .map((group) => {
      const [best, ...others] = [...group].sort(
        (a, b) => TREND_RANK[b.trend] - TREND_RANK[a.trend],
      );
      return {
        muscles: best.muscles,
        bestExercise: best.name,
        alternatives: others.map((e) => e.name),
      };
    });
}

/** Volume hebdomadaire moyen de chaque muscle et son statut RELATIF aux autres, du plus au moins
 *  travaillé. */
function rankMuscleVolumes(
  tonnageByMuscle: ReadonlyMap<MuscleId, number>,
  weekCount: number,
): MuscleVolumeEntry[] {
  const weekly = (tonnage: number) => round(tonnage / Math.max(1, weekCount));
  const medianVolume = median([...tonnageByMuscle.values()].map(weekly));
  const comparable = tonnageByMuscle.size >= MIN_TRAINED_MUSCLES_FOR_STATUS && medianVolume > 0;
  const statusOf = (volume: number): MuscleTrainingStatus => {
    if (volume === 0) return "neglige";
    if (comparable && volume < medianVolume * UNDER_TRAINED_RATIO) return "sous-entraine";
    if (comparable && volume > medianVolume * OVER_TRAINED_RATIO) return "surentraine";
    return "equilibre";
  };
  return ALL_MUSCLES.map((muscle) => {
    const weeklyVolume = weekly(tonnageByMuscle.get(muscle) ?? 0);
    return { muscle, weeklyVolume, status: statusOf(weeklyVolume) };
  }).sort((a, b) => b.weeklyVolume - a.weeklyVolume);
}

/** Muscles dont moins d'un tiers des exercices suivis (au moins deux) progressent. */
function slowProgressMuscles(exercises: readonly ExerciseProgress[]): MuscleId[] {
  return ALL_MUSCLES.filter((muscle) => {
    const trends = exercises.filter((e) => e.trend !== "nouveau" && e.muscles.includes(muscle));
    const progressing = trends.filter((e) => e.trend === "progression").length;
    return trends.length >= 2 && progressing / trends.length < 0.34;
  });
}

/** Volume total des semaines où un exercice a battu son record — au moins 2 pour être fiable. */
function volumeBeforeRecords(
  performances: readonly Performance[],
  weeklyTonnage: ReadonlyMap<string, number>,
): number | null {
  const best = new Map<string, number>();
  const recordWeeks = new Set<string>();
  for (const { key, topWeight, week } of performances) {
    const previous = best.get(key) ?? 0;
    if (topWeight <= previous) continue;
    best.set(key, topWeight);
    if (previous > 0) recordWeeks.add(week); // pas le tout premier essai
  }
  return recordWeeks.size >= 2
    ? round(median([...recordWeeks].map((week) => weeklyTonnage.get(week)!)))
    : null;
}

/** Séries d'au moins 3 semaines entraînées de suite dont le tonnage monte à chaque fois. */
function countProgressionCycles(tonnages: readonly number[]): number {
  let cycles = 0;
  let run = 1;
  tonnages.forEach((tonnage, i) => {
    run = i > 0 && tonnage > tonnages[i - 1] * (1 + TREND_NOISE_BAND) ? run + 1 : 1;
    if (run === 3) cycles += 1;
  });
  return cycles;
}

/** Fatigue systémique : volume et fréquence récents face à l'habitude, et part d'exercices en
 *  régression. Complète la récupération PAR MUSCLE (recovery map), sans la dupliquer. */
function assessFatigue(input: {
  tonnages: readonly number[];
  sessionsLastWeek: number;
  weeklyFrequency: number;
  regressionRatio: number;
}): FatigueAssessment {
  const usual = average(input.tonnages.slice(0, -2));
  const signals: Array<[boolean, number, string]> = [
    [
      usual > 0 && average(input.tonnages.slice(-2)) > usual * 1.3,
      2,
      "volume des 2 dernières semaines nettement supérieur à ton habitude",
    ],
    [
      input.sessionsLastWeek >= 4 && input.sessionsLastWeek > input.weeklyFrequency * 1.4,
      2,
      "fréquence des 7 derniers jours plus élevée que ton rythme habituel",
    ],
    [
      input.regressionRatio >= 0.4,
      2,
      "plusieurs exercices suivis montrent une charge en baisse récemment",
    ],
    [
      input.regressionRatio >= 0.25 && input.regressionRatio < 0.4,
      1,
      "quelques exercices suivis montrent une charge en baisse récemment",
    ],
  ];
  const active = signals.filter(([applies]) => applies);
  const score = active.reduce((sum, [, points]) => sum + points, 0);
  return {
    level: score >= 3 ? "élevée" : score >= 1 ? "modérée" : "faible",
    reasons: active.map(([, , reason]) => reason),
  };
}

/** La plage de répétitions pratiquée est le signal principal ; au-delà de 12, une fréquence élevée
 *  sans hausse de volume signale une dépense plutôt qu'une progression d'endurance. */
function inferGoal(
  avgReps: number,
  weeklyFrequency: number,
  tonnages: readonly number[],
): AutoGoal {
  if (avgReps <= 6) return "force";
  if (avgReps <= 12) return "hypertrophie";
  const mid = Math.floor(tonnages.length / 2);
  const older = average(tonnages.slice(0, mid));
  const rising = older > 0 && average(tonnages.slice(mid)) > older;
  return weeklyFrequency >= 3 && !rising ? "perte de poids" : "endurance";
}

export function inferSenseiAutoProfile(
  workouts: ReadonlyArray<AutoProfileWorkout> | null | undefined,
): SenseiAutoProfile {
  const sessions = (workouts ?? [])
    .filter((w) => (w.discipline ?? "muscu") === "muscu")
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const played = sessions
    .map((w) => ({
      date: w.date,
      exercises: (w.exercises ?? [])
        .map((ex) => readPerformance(w.date, ex))
        .filter((p) => p.sets.length > 0),
    }))
    .filter((s) => s.exercises.length > 0);
  // Aucune série exploitable (ex. séances abandonnées en cours) : aucun signal réel.
  if (played.length === 0) return { ...EMPTY_PROFILE, sessionsConsidered: sessions.length };

  const performances = played.flatMap((s) => s.exercises);
  const sets = performances.flatMap((p) => p.sets);
  const weeklyTonnage = new Map<string, number>();
  const tonnageByMuscle = new Map<MuscleId, number>();
  for (const { week, muscles, tonnage } of performances.filter((p) => p.tonnage > 0)) {
    weeklyTonnage.set(week, (weeklyTonnage.get(week) ?? 0) + tonnage);
    for (const muscle of muscles) {
      tonnageByMuscle.set(muscle, (tonnageByMuscle.get(muscle) ?? 0) + tonnage);
    }
  }
  const tonnages = [...weeklyTonnage.keys()].sort().map((week) => weeklyTonnage.get(week)!);

  const lastSessionDate = sessions[sessions.length - 1].date;
  const weeksSpan = Math.max(1, daysBetween(sessions[0].date, lastSessionDate) / 7);
  const weeklyFrequency = sessions.length / weeksSpan;

  const tracked = trackExercises(performances);
  const exercises = tracked.map((e) => e.progress);
  const compared = exercises.filter((e) => e.trend !== "nouveau");
  const shareOf = (trend: ExerciseTrend) =>
    compared.length > 0 ? compared.filter((e) => e.trend === trend).length / compared.length : 0;
  const atRecord = exercises.filter(
    (e) => e.sessionsTracked >= 2 && e.lastWeight >= e.personalRecord,
  ).length;
  const gapWeeks = (e: TrackedExercise) => daysBetween(e.lastDate, lastSessionDate) / 7;
  const stagnation = (e: TrackedExercise) => e.progress.stagnantWeeks ?? 0;

  const muscleVolumes = rankMuscleVolumes(tonnageByMuscle, weeklyTonnage.size);
  const underTrained = muscleVolumes
    .filter((m) => m.status === "neglige" || m.status === "sous-entraine")
    .map((m) => m.muscle);
  const fillsGap = (e: NeverDoneExercise) =>
    e.muscles.some((m) => underTrained.includes(m)) ? 1 : 0;
  const practiced = new Set(
    performances.filter((p) => p.topWeight > 0).map((p) => normalize(p.name)),
  );

  // Plus de séances, plus de fréquence, une surcharge qui tient dans la durée et un travail
  // musculaire large font monter le niveau.
  const levelScore =
    (sessions.length >= 25 ? 2 : sessions.length >= 8 ? 1 : 0) +
    (weeklyFrequency >= 2.5 ? 2 : weeklyFrequency >= 1.2 ? 1 : 0) +
    (shareOf("progression") >= 0.5 ? 1 : 0) +
    (atRecord >= 2 ? 1 : 0) +
    (tonnageByMuscle.size >= 6 ? 1 : 0);
  const durations = sessions.map((w) => w.duration_minutes ?? 0).filter((minutes) => minutes > 0);
  const rests = sets.map((s) => s.rest).filter((seconds) => seconds > 0);
  const muscles = (entries: readonly MuscleVolumeEntry[]) =>
    entries.slice(0, 3).map((m) => m.muscle);

  return {
    level: levelScore >= 6 ? "avancé" : levelScore >= 3 ? "intermédiaire" : "débutant",
    goal: inferGoal(averageReps(sets), weeklyFrequency, tonnages),
    sessionsConsidered: sessions.length,
    weeklyFrequency: round(weeklyFrequency, 1),
    avgSessionDurationMinutes: durations.length > 0 ? round(average(durations)) : null,
    avgRestSeconds: rests.length > 0 ? round(average(rests)) : null,
    optimalWeeklyVolume: volumeBeforeRecords(performances, weeklyTonnage),
    progressionCyclesCompleted: countProgressionCycles(tonnages),
    mostTrainedMuscles: muscles(muscleVolumes.filter((m) => m.weeklyVolume > 0)),
    leastTrainedMuscles: muscles(
      [...muscleVolumes].sort((a, b) => a.weeklyVolume - b.weeklyVolume),
    ),
    overTrainedMuscles: muscles(muscleVolumes.filter((m) => m.status === "surentraine")),
    exerciseProgress: exercises.slice(0, MAX_TRACKED_EXERCISES),
    neverDoneExercises: EXERCISE_CATALOG.filter((name) => !practiced.has(normalize(name)))
      .map((name) => ({ name, muscles: exerciseToMuscles(name) }))
      .filter((e) => e.muscles.length > 0)
      .sort((a, b) => fillsGap(b) - fillsGap(a))
      .slice(0, MAX_NEVER_DONE),
    recentSessions: played
      .slice(-MAX_RECENT_SESSIONS)
      .reverse()
      .map((s) => ({
        date: s.date,
        exerciseNames: s.exercises.map((p) => p.name),
        avgReps: round(averageReps(s.exercises.flatMap((p) => p.sets)), 1),
      })),
    bestProgressingExercises: topNames(
      tracked.filter((e) => e.progress.trend === "progression"),
      (e) => e.weeklyRate,
    ),
    chronicStagnationExercises: topNames(
      tracked.filter((e) => stagnation(e) >= CHRONIC_STAGNATION_WEEKS),
      stagnation,
    ),
    abandonedExercises: topNames(
      tracked.filter((e) => e.progress.sessionsTracked >= 3 && gapWeeks(e) >= ABANDONED_GAP_WEEKS),
      gapWeeks,
    ),
    bestVariants: compareVariants(exercises),
    fatigue: assessFatigue({
      tonnages,
      sessionsLastWeek: sessions.filter((s) => daysBetween(s.date, lastSessionDate) <= 7).length,
      weeklyFrequency,
      regressionRatio: compared.length >= 2 ? shareOf("regression") : 0,
    }),
    weakPoints: [...new Set([...underTrained, ...slowProgressMuscles(exercises)])].slice(
      0,
      MAX_WEAK_POINTS,
    ),
  };
}

/** Explication concise des choix de Sensei pour LA séance qui vient d'être
 *  générée — basée uniquement sur les données réelles déjà calculées ci-
 *  dessus, jamais un texte libre inventé par l'IA (voir en-tête de fichier :
 *  demande explicite Nathan "basé uniquement sur les données réelles").
 *  Compare les noms d'exercices réellement retenus par l'IA aux signaux du
 *  profil pour ne citer que ce qui s'est vraiment produit. Bornée à 4
 *  raisons, chacune une phrase courte.
 *
 *  Comparaison par NOM normalisé assumée (pas identityKey) : l'IA renvoie du
 *  texte libre (generatedExerciseNames) sans notion d'exercise_reference_id
 *  — il n'existe rien de plus fiable à comparer ici, voir en-tête de
 *  fichier / cortex-phase3-gouvernance (catégorie "traitements sémantiques
 *  IA" explicitement acceptée par Nathan). */
export function buildSenseiExplanation(
  profile: SenseiAutoProfile,
  generatedExerciseNames: ReadonlyArray<string>,
): string[] {
  const generatedKeys = new Set(generatedExerciseNames.map((n) => normalize(n)));
  const reasons: string[] = [];

  if (profile.fatigue.level === "élevée") {
    reasons.push("Volume et intensité réduits : signes de fatigue accumulée détectés.");
  }

  const progressingReused = profile.exerciseProgress.filter(
    (e) => e.trend === "progression" && generatedKeys.has(normalize(e.name)),
  );
  if (progressingReused.length > 0) {
    reasons.push(
      `Charge augmentée sur ${progressingReused
        .slice(0, 2)
        .map((e) => e.name)
        .join(", ")} grâce à une progression constante.`,
    );
  }

  const stagnantDropped = profile.exerciseProgress.filter(
    (e) =>
      e.trend === "stagnation" &&
      (e.stagnantWeeks ?? 0) >= CHRONIC_STAGNATION_WEEKS &&
      !generatedKeys.has(normalize(e.name)),
  );
  if (stagnantDropped.length > 0) {
    reasons.push(
      `Variante changée pour sortir "${stagnantDropped[0].name}" d'une stagnation de ${stagnantDropped[0].stagnantWeeks} semaines.`,
    );
  }

  const addedForWeakPoint = profile.neverDoneExercises.filter((e) =>
    generatedKeys.has(normalize(e.name)),
  );
  if (addedForWeakPoint.length > 0) {
    reasons.push(
      `Ajout de "${addedForWeakPoint[0].name}" pour renforcer un groupe musculaire moins développé.`,
    );
  }

  return reasons.slice(0, 4);
}
