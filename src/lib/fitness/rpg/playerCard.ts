/**
 * LA CARTE JOUEUR — LA RÈGLE, EN PUR (choix de Nathan, 15/12/2026).
 *
 * Logique PURE (zéro React, zéro Supabase, zéro couleur). Trois écrans la lisent :
 *  - la carte de l'Accueil (note globale, 6 stats et leur jauge, rien d'autre) ;
 *  - la page Progrès (paliers, attributs sur 20, radar, courbe, rapport de l'entraîneur) ;
 *  - le combat contre le fantôme en fin de séance (et le fantôme affiché pendant la séance).
 *
 * ── Les points ──
 * Points d'une série = 1RM estimé (Epley, `estimate1RM`) × 10. 60 kg × 10 → 800 pts ;
 * 60 kg × 11 → 820 pts. Au poids du corps (charge vide) : répétitions × 10. Les points ne se
 * comparent QU'au sein d'un même exercice (un round), jamais entre deux exercices.
 * Une série au temps (`timedSets.ts`) convertit ses secondes en répétitions, à `SECONDS_PER_REP`
 * chacune. Des secondes ne se comparent pas à des répétitions : un exercice fait des deux façons a
 * deux marques.
 *
 * ── La jauge et les paliers (règle « ça monte, mais ça se mérite », choix de Nathan, 26/12/2026) ──
 * Chaque groupe (PEC, DOS, ÉPA, BRA, JAM, ABS) part de `BASE_STAT` à la première séance retenue
 * (jamais avant le 01/02/2026). Chaque série validée remplit la jauge de son groupe ; un cours
 * (Lagree…) compte `COURSE_GAUGE_POINTS` séries dans chaque groupe de ses zones. Jauge pleine = +1.
 * Une marque battue vaut une jauge pleine, tout de suite. Une stat ne baisse jamais.
 * À chaque PALIER (`PALIERS`), le groupe attend d'avoir assez de semaines travaillées ET assez de
 * marques battues depuis le départ. Pendant l'attente, le travail va en réserve (`MAX_RESERVE`
 * points au plus) et tombe d'un coup quand le palier passe. `COURSES_PER_MARK` cours valent une
 * marque, `MAX_COURSE_MARKS` au plus : le Lagree seul mène à 80, pas au-delà.
 *
 * ── Le combat ──
 * Une séance de musculation affronte la précédente séance terminée du MÊME nom (son fantôme).
 * Chaque exercice présent des deux côtés est un round : meilleur score de points contre meilleur
 * score de points. Plus de rounds gagnés que perdus = victoire ; l'inverse = défaite ; sinon nul.
 */

import { estimate1RM } from "@/lib/fitness/strength";
import { normalize } from "@/lib/fitness/exerciseCatalog";
import { performedSets, type ExerciseRowLike } from "@/lib/fitness/performedSets";
import { identityKey } from "@/lib/fitness/recentExercises";
import {
  HOLD_STEP,
  describeSeconds,
  effortOf,
  heldFor,
  heldSeconds,
  type Effort,
} from "@/lib/fitness/timedSets";
import { addDaysYMD, localWeekStartYMD } from "@/lib/dates";
import {
  STRENGTH_FLOOR_DATE,
  groupForCategory,
  groupFromName,
  type StrengthGroup,
} from "@/lib/fitness/rpg/strengthGroups";
import { groupBy } from "@/lib/groupBy";

// ── Groupes ─────────────────────────────────────────────────────────────

export type PlayerGroup = StrengthGroup | "abdos";

/** Ordre du radar, sens horaire depuis le haut. */
export const PLAYER_GROUPS: readonly PlayerGroup[] = [
  "pec",
  "epaules",
  "bras",
  "abdos",
  "jambes",
  "dos",
];

export const PLAYER_GROUP_CODES: Record<PlayerGroup, string> = {
  pec: "PEC",
  dos: "DOS",
  epaules: "ÉPA",
  bras: "BRA",
  jambes: "JAM",
  abdos: "ABS",
};

export const PLAYER_GROUP_NAMES: Record<PlayerGroup, string> = {
  pec: "Pectoraux",
  dos: "Dos",
  epaules: "Épaules",
  bras: "Bras",
  jambes: "Jambes",
  abdos: "Abdos",
};

const ABS_KEYWORDS = [
  "crunch",
  "gainage",
  "planche",
  "plank",
  "abdo",
  "releve de jambes",
  "releves de jambes",
  "leg raise",
  "chaise romaine",
  "rollout",
  "roll out",
  "russian twist",
  "obliques",
];

/** Rayons du catalogue qui ne font pas monter la force, même si le nom cite un muscle. */
const NOT_STRENGTH = new Set(["etirements", "mobilite", "cardio"]);

export function playerGroupFor(
  name: string,
  category: string | null | undefined,
): PlayerGroup | null {
  const section = normalize(category ?? "");
  if (NOT_STRENGTH.has(section)) return null;
  if (section.startsWith("abdo")) return "abdos";
  const byCategory = groupForCategory(category);
  if (byCategory) return byCategory;
  const key = ` ${normalize(name)} `;
  if (ABS_KEYWORDS.some((w) => key.includes(` ${w}`))) return "abdos";
  return groupFromName(name);
}

/** Zones d'un cours (`metadata.muscleZones`) → groupes de la carte. */
const ZONE_GROUPS: Record<string, PlayerGroup> = {
  abdos: "abdos",
  obliques: "abdos",
  gainage: "abdos",
  fessiers: "jambes",
  quadriceps: "jambes",
  ischio: "jambes",
  ischios: "jambes",
  mollets: "jambes",
  jambes: "jambes",
  pectoraux: "pec",
  dos: "dos",
  epaules: "epaules",
  biceps: "bras",
  triceps: "bras",
  bras: "bras",
};

// ── Réglages (éditer ici, jamais le moteur) ─────────────────────────────

export const BASE_STAT = 40;
const MAX_STAT = 99;
const COURSE_GAUGE_POINTS = 10;
const MAX_RESERVE = 3;
export const COURSES_PER_MARK = 8;
export const MAX_COURSE_MARKS = 3;

/** Ce qu'il faut avoir fait, muscle par muscle, pour dépasser chaque palier. */
export const PALIERS = [
  { at: 60, weeks: 6, marks: 1 },
  { at: 70, weeks: 10, marks: 3 },
  { at: 80, weeks: 16, marks: 8 },
  { at: 85, weeks: 24, marks: 12 },
  { at: 90, weeks: 36, marks: 18 },
  { at: 95, weeks: 52, marks: 26 },
] as const;

/** Séries nécessaires pour passer de `value` à `value + 1`. */
export function gaugeNeed(value: number): number {
  return Math.ceil(4 + (value - BASE_STAT) * 0.35) * 1.4;
}

// ── Points ──────────────────────────────────────────────────────────────

/** Le rythme d'une répétition contrôlée, sans pause. */
const SECONDS_PER_REP = 2.5;

/** Points d'une série ; `null` si elle n'est pas exploitable. */
export function setPoints(
  weight: number | null | undefined,
  effort: number | null | undefined,
  seconds: number | null = null,
): number | null {
  const reps = seconds === null ? effort : seconds / SECONDS_PER_REP;
  if (typeof reps !== "number" || !Number.isFinite(reps) || reps <= 0) return null;
  if (typeof weight === "number" && Number.isFinite(weight) && weight > 0) {
    const orm = estimate1RM(weight, reps);
    return orm === null ? null : Math.round(orm * 10);
  }
  return Math.round(reps * 10);
}

interface BestSet {
  points: number;
  weight: number | null;
  reps: number;
  /** Une série au temps : les secondes tenues. */
  duration_seconds?: number | null;
}

/** Un exercice qui refait la même meilleure série, séance après séance, et la marque à viser. */
export interface StalledExercise {
  key: string;
  exerciseName: string;
  count: number;
  /** Sans charge : au poids du corps. */
  best: BestSet;
  target: BestSet;
}

/** Meilleure série validée (le plus de points ; à égalité, la plus lourde). */
export function bestSet(
  sets: ReadonlyArray<Effort & { weight: number | null; completed?: boolean | null }>,
  { requireCompleted = true }: { requireCompleted?: boolean } = {},
): BestSet | null {
  let best: BestSet | null = null;
  for (const s of sets) {
    if (requireCompleted && s.completed !== true) continue;
    const p = setPoints(s.weight, s.reps, heldSeconds(s));
    if (p === null) continue;
    const w = typeof s.weight === "number" && s.weight > 0 ? s.weight : null;
    if (!best || p > best.points || (p === best.points && (w ?? 0) > (best.weight ?? 0))) {
      best = { points: p, weight: w, ...effortOf(s), reps: s.reps ?? 1 };
    }
  }
  return best;
}

/** La marque à battre : même charge, une répétition (ou cinq secondes) de plus. */
export function nextTarget(best: BestSet): BestSet {
  const held = heldSeconds(best);
  if (held !== null) {
    const seconds = held + HOLD_STEP;
    const points = setPoints(best.weight, 1, seconds) ?? best.points + 10;
    return { weight: best.weight, ...heldFor(seconds), points };
  }
  const reps = best.reps + 1;
  return { weight: best.weight, reps, points: setPoints(best.weight, reps) ?? best.points + 10 };
}

// ── Entrées ─────────────────────────────────────────────────────────────

export interface PlayerWorkout {
  id: string;
  date: string;
  status: string;
  name?: string | null;
  discipline?: string | null;
  duration_minutes?: number | null;
  metadata?: unknown;
  created_at?: string | null;
}

export interface PlayerExercise extends Omit<ExerciseRowLike, "exercise_sets"> {
  id: string;
  workout_id: string;
  name: string;
  exercise_reference_id?: string | null;
  position?: number | null;
}

export interface PlayerSet {
  exercise_id: string;
  set_number?: number | null;
  reps: number | null;
  weight: number | null;
  duration_seconds?: number | null;
  completed: boolean | null;
}

export interface PlayerCardInput {
  workouts: readonly PlayerWorkout[];
  exercises: readonly PlayerExercise[];
  sets: readonly PlayerSet[];
  categoryByReferenceId: ReadonlyMap<string, string | null>;
  todayDate: string;
}

// ── Préparation : une séance = des exercices avec leur meilleure série ───

interface SessionExercise {
  key: string;
  name: string;
  group: PlayerGroup | null;
  position: number;
  sets: number;
  best: BestSet | null;
  signature: string;
}

interface Session {
  workout: PlayerWorkout;
  muscu: boolean;
  courseGroups: PlayerGroup[];
  courseMinutes: number;
  exercises: SessionExercise[];
}

function isMuscu(w: PlayerWorkout): boolean {
  return (w.discipline ?? "muscu") === "muscu";
}

function courseInfo(w: PlayerWorkout): { groups: PlayerGroup[]; minutes: number } {
  if (isMuscu(w)) return { groups: [], minutes: 0 };
  const meta = (w.metadata ?? {}) as { course?: unknown; muscleZones?: unknown };
  const zones = Array.isArray(meta.muscleZones) ? meta.muscleZones : [];
  const groups = new Set<PlayerGroup>();
  for (const z of zones) {
    if (typeof z !== "string") continue;
    const g = ZONE_GROUPS[normalize(z)];
    if (g) groups.add(g);
  }
  // Anciens cours enregistrés sans zones (juillet 2026) : un Lagree travaille jambes et abdos.
  if (groups.size === 0 && (meta.course === "lagree" || /lagree|pilates/i.test(w.name ?? ""))) {
    groups.add("jambes");
    groups.add("abdos");
  }
  const minutes =
    typeof w.duration_minutes === "number" && w.duration_minutes > 1 ? w.duration_minutes : 0;
  return { groups: [...groups], minutes };
}

function sortKey(w: PlayerWorkout): string {
  return `${w.date}|${w.created_at ?? ""}|${w.id}`;
}

function prepare(input: PlayerCardInput, extraIds: ReadonlySet<string> = new Set()): Session[] {
  const byWorkout = new Map<string, PlayerWorkout>();
  for (const w of input.workouts) {
    if (!w.date || w.date < STRENGTH_FLOOR_DATE || w.date > input.todayDate) continue;
    if (w.status !== "completed" && !extraIds.has(w.id)) continue;
    byWorkout.set(w.id, w);
  }
  const setsByExercise = groupBy(input.sets, (s) => s.exercise_id);
  const exByWorkout = new Map<string, SessionExercise[]>();
  for (const ex of input.exercises) {
    const w = byWorkout.get(ex.workout_id);
    if (!w || !isMuscu(w) || !ex.name?.trim()) continue;
    const refId = ex.exercise_reference_id ?? null;
    const sets = performedSets({ ...ex, exercise_sets: setsByExercise.get(ex.id) });
    const best = bestSet(sets, { requireCompleted: false });
    const identity = identityKey({ name: ex.name, exercise_reference_id: refId });
    const key = heldSeconds(best) === null ? identity : `${identity}|temps`;
    const entry: SessionExercise = {
      key,
      name: ex.name.trim(),
      group: playerGroupFor(ex.name, refId ? input.categoryByReferenceId.get(refId) : null),
      position: ex.position ?? 0,
      sets: sets.length,
      best,
      signature: `${key}:${sets.map((s) => `${s.weight ?? 0}x${heldSeconds(s) ?? s.reps}`).join(",")}`,
    };
    const list = exByWorkout.get(w.id);
    if (list) list.push(entry);
    else exByWorkout.set(w.id, [entry]);
  }
  return [...byWorkout.values()]
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)))
    .map((w) => {
      const c = courseInfo(w);
      return {
        workout: w,
        muscu: isMuscu(w),
        courseGroups: c.groups,
        courseMinutes: c.minutes,
        exercises: (exByWorkout.get(w.id) ?? []).sort((a, b) => a.position - b.position),
      };
    });
}

// ── Simulation du farm ──────────────────────────────────────────────────

export interface PlayerStat {
  group: PlayerGroup;
  value: number;
  /** Valeur 30 jours plus tôt (le fantôme du radar). */
  value30: number;
  gauge: number;
  need: number;
  /** Arrêté au palier : il manque des semaines ou des marques. */
  locked: boolean;
  /** Points gagnés pendant l'attente, versés quand le palier passe. */
  reserve: number;
  /** Le palier en cours ou le prochain ; `null` une fois le dernier passé. */
  palier: PalierProgress | null;
}

export interface PalierProgress {
  at: number;
  weeks: number;
  weeksNeeded: number;
  marks: number;
  marksNeeded: number;
}

/** « encore 2 semaines et 1 marque », ou `null` quand toutes les conditions sont remplies. */
export function missingForPalier(palier: PalierProgress): string | null {
  const count = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
  const weeks = Math.max(0, palier.weeksNeeded - palier.weeks);
  const marks = Math.max(0, palier.marksNeeded - palier.marks);
  const parts = [weeks > 0 && count(weeks, "semaine"), marks > 0 && count(marks, "marque")];
  const text = parts.filter(Boolean).join(" et ");
  return text ? `encore ${text}` : null;
}

interface SimStat {
  value: number;
  gauge: number;
  locked: boolean;
  reserve: number;
  weeks: Set<string>;
  records: number;
  courses: number;
}

interface SimResult {
  stats: Record<PlayerGroup, SimStat>;
  /** Séances dont au moins un exercice a battu sa marque, par groupe. */
  recordDates: Array<{ date: string; group: PlayerGroup; exercise: string }>;
  history: Array<{ date: string; overall: number }>;
  bestByKey: Map<
    string,
    {
      best: BestSet;
      name: string;
      group: PlayerGroup | null;
      count: number;
      lastDate: string;
    }
  >;
  startDate: string | null;
}

function emptyStats(): Record<PlayerGroup, SimStat> {
  return Object.fromEntries(
    PLAYER_GROUPS.map((g) => [
      g,
      {
        value: BASE_STAT,
        gauge: 0,
        locked: false,
        reserve: 0,
        weeks: new Set<string>(),
        records: 0,
        courses: 0,
      },
    ]),
  ) as Record<PlayerGroup, SimStat>;
}

function overallOf(values: readonly number[]): number {
  if (values.length === 0) return BASE_STAT;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

const marksOf = (stat: SimStat) =>
  stat.records + Math.min(MAX_COURSE_MARKS, Math.floor(stat.courses / COURSES_PER_MARK));

function canPass(stat: SimStat): boolean {
  const palier = PALIERS.find((p) => p.at === stat.value);
  return !palier || (stat.weeks.size >= palier.weeks && marksOf(stat) >= palier.marks);
}

/** Verse `series` dans la jauge ; au palier fermé, dans la réserve. */
function feed(stat: SimStat, series: number) {
  if (stat.locked) {
    stat.reserve = Math.min(MAX_RESERVE, stat.reserve + series / gaugeNeed(stat.value));
    return;
  }
  stat.gauge += series;
  while (stat.value < MAX_STAT && stat.gauge >= gaugeNeed(stat.value)) {
    stat.gauge -= gaugeNeed(stat.value);
    stat.value += 1;
    if (!canPass(stat)) {
      const rest = stat.gauge;
      stat.gauge = 0;
      stat.locked = true;
      feed(stat, rest);
      return;
    }
  }
  if (stat.value >= MAX_STAT) stat.gauge = 0;
}

/** Le palier s'ouvre dès que ses conditions sont remplies : la réserve tombe d'un coup. */
function openPalier(stat: SimStat) {
  if (!stat.locked || !canPass(stat)) return;
  const points = Math.floor(stat.reserve);
  const rest = stat.reserve - points;
  stat.locked = false;
  stat.reserve = 0;
  stat.value += points;
  stat.gauge = rest * gaugeNeed(stat.value);
}

function palierOf(stat: SimStat): PalierProgress | null {
  const next = PALIERS.find((p) => p.at > stat.value || (p.at === stat.value && stat.locked));
  if (!next) return null;
  return {
    at: next.at,
    weeks: stat.weeks.size,
    weeksNeeded: next.weeks,
    marks: marksOf(stat),
    marksNeeded: next.marks,
  };
}

function simulate(sessions: readonly Session[], stopBeforeId?: string): SimResult {
  const stats = emptyStats();
  const recordDates: SimResult["recordDates"] = [];
  const history: SimResult["history"] = [];
  const bestByKey: SimResult["bestByKey"] = new Map();
  let startDate: string | null = null;

  for (const s of sessions) {
    if (stopBeforeId && s.workout.id === stopBeforeId) break;
    const date = s.workout.date;
    const fedPoints = new Map<PlayerGroup, number>();
    const recordGroups = new Set<PlayerGroup>();

    if (s.muscu) {
      for (const ex of s.exercises) {
        if (!ex.group || ex.sets === 0) continue;
        fedPoints.set(ex.group, (fedPoints.get(ex.group) ?? 0) + ex.sets);
        if (!ex.best) continue;
        const prev = bestByKey.get(ex.key);
        const beaten = prev !== undefined && ex.best.points > prev.best.points;
        if (beaten) {
          recordGroups.add(ex.group);
          recordDates.push({ date, group: ex.group, exercise: ex.name });
        }
        bestByKey.set(ex.key, {
          best: prev && !beaten ? prev.best : ex.best,
          name: ex.name,
          group: prev ? prev.group : ex.group,
          count: (prev?.count ?? 0) + 1,
          lastDate: date,
        });
      }
    } else {
      for (const g of s.courseGroups)
        fedPoints.set(g, (fedPoints.get(g) ?? 0) + COURSE_GAUGE_POINTS);
    }
    if (fedPoints.size === 0) continue;
    startDate ??= date;

    const week = localWeekStartYMD(new Date(`${date}T12:00:00`));
    for (const [g, series] of fedPoints) {
      const st = stats[g];
      st.weeks.add(week);
      if (!s.muscu) st.courses += 1;
      if (recordGroups.has(g)) st.records += 1;
      openPalier(st);
      if (recordGroups.has(g)) feed(st, gaugeNeed(st.value));
      feed(st, series);
    }
    history.push({
      date,
      overall:
        Math.round(
          (PLAYER_GROUPS.reduce((n, g) => n + stats[g].value, 0) / PLAYER_GROUPS.length) * 10,
        ) / 10,
    });
  }
  return { stats, recordDates, history, bestByKey, startDate };
}

// ── Combat ──────────────────────────────────────────────────────────────

type RoundResult = "win" | "draw" | "loss";
type FightResult = "V" | "N" | "D";

interface FightRound {
  name: string;
  me: BestSet;
  ghost: BestSet;
  result: RoundResult;
}

export interface Fight {
  workoutId: string;
  name: string;
  ghostDate: string;
  rounds: FightRound[];
  wins: number;
  draws: number;
  losses: number;
  result: FightResult;
  /** Nuls d'affilée contre ce fantôme (séances du même nom), celui-ci compris. */
  drawStreak: number;
}

function fightOf(session: Session, ghost: Session): Omit<Fight, "drawStreak"> | null {
  const ghostByKey = new Map(ghost.exercises.map((e) => [e.key, e]));
  const rounds: FightRound[] = [];
  for (const ex of session.exercises) {
    const g = ghostByKey.get(ex.key);
    if (!g || !ex.best || !g.best) continue;
    const result: RoundResult =
      ex.best.points > g.best.points ? "win" : ex.best.points < g.best.points ? "loss" : "draw";
    rounds.push({ name: ex.name, me: ex.best, ghost: g.best, result });
  }
  if (rounds.length === 0) return null;
  const wins = rounds.filter((r) => r.result === "win").length;
  const losses = rounds.filter((r) => r.result === "loss").length;
  return {
    workoutId: session.workout.id,
    name: (session.workout.name ?? "").trim(),
    ghostDate: ghost.workout.date,
    rounds,
    wins,
    draws: rounds.length - wins - losses,
    losses,
    result: wins > losses ? "V" : wins < losses ? "D" : "N",
  };
}

function allFights(sessions: readonly Session[]): Fight[] {
  const lastByName = new Map<string, Session>();
  const streakByName = new Map<string, number>();
  const fights: Fight[] = [];
  for (const s of sessions) {
    if (!s.muscu) continue;
    const nameKey = normalize(s.workout.name ?? "");
    if (!nameKey || s.exercises.length === 0) continue;
    const ghost = lastByName.get(nameKey);
    if (ghost) {
      const f = fightOf(s, ghost);
      if (f) {
        const streak = f.result === "N" ? (streakByName.get(nameKey) ?? 0) + 1 : 0;
        streakByName.set(nameKey, streak);
        fights.push({ ...f, drawStreak: streak });
      }
    }
    lastByName.set(nameKey, s);
  }
  return fights;
}

/**
 * Le combat d'UNE séance contre son fantôme. La séance visée est retenue même si sa clôture
 * n'est pas encore confirmée (écran de fin de séance). `null` : pas de fantôme (premier passage
 * de ce nom, cours, aucun exercice commun).
 */
export function buildFight(input: PlayerCardInput, workoutId: string): Fight | null {
  const sessions = prepare(input, new Set([workoutId]));
  const fights = allFights(sessions);
  return fights.find((f) => f.workoutId === workoutId) ?? null;
}

export interface StatChange {
  group: PlayerGroup;
  before: number;
  after: number;
  /** Palier passé pendant cette séance. */
  broke: boolean;
  gaugeAfter: number;
  needAfter: number;
  lockedAfter: boolean;
}

/** Ce que la séance a fait bouger sur la carte (groupes touchés uniquement). */
export function statChangesForWorkout(input: PlayerCardInput, workoutId: string): StatChange[] {
  const sessions = prepare(input, new Set([workoutId]));
  const target = sessions.find((s) => s.workout.id === workoutId);
  if (!target) return [];
  const before = simulate(sessions, workoutId).stats;
  const idx = sessions.indexOf(target);
  const after = simulate(sessions.slice(0, idx + 1)).stats;
  const touched = new Set<PlayerGroup>([
    ...target.exercises.filter((e) => e.group && e.sets > 0).map((e) => e.group as PlayerGroup),
    ...target.courseGroups,
  ]);
  return PLAYER_GROUPS.filter((g) => touched.has(g)).map((g) => ({
    group: g,
    before: before[g].value,
    after: after[g].value,
    broke: before[g].locked && after[g].value > before[g].value,
    gaugeAfter: Math.floor(after[g].gauge),
    needAfter: Math.ceil(gaugeNeed(after[g].value)),
    lockedAfter: after[g].locked,
  }));
}

// ── La carte complète ───────────────────────────────────────────────────

interface Attribute {
  key: "regularite" | "volume" | "progression" | "endurance";
  label: string;
  value: number;
  detail: string;
}

interface ReportLine {
  tone: "ok" | "warn";
  title: string;
  detail: string;
}

export interface PlayerCardModel {
  stats: Record<PlayerGroup, PlayerStat>;
  overall: number;
  overall30: number;
  startDate: string | null;
  history: Array<{ date: string; overall: number }>;
  attributes: Attribute[];
  report: ReportLine[];
  strongest: PlayerGroup | null;
  weakest: PlayerGroup | null;
  /** Séances retenues depuis le départ de la carte (musculation et cours). */
  sessionsCount: number;
  /** Les exercices encore pratiqués et bloqués (3 séances au moins), le plus long blocage d'abord. */
  stalled: StalledExercise[];
  /** Plus longue stagnation de la note globale (≥ 6 semaines, gain ≤ 1,5). */
  plateau: { from: string; to: string; gain: number } | null;
}

const clamp20 = (n: number) => Math.max(1, Math.min(20, Math.round(n)));

function formatDateFr(ymd: string): string {
  const [, m, d] = ymd.split("-");
  return `${d}/${m}`;
}

export function formatPoints(points: number): string {
  return points.toLocaleString("fr-FR");
}

export function formatKgRepsFr(set: Pick<BestSet, "weight" | "reps" | "duration_seconds">): string {
  const seconds = heldSeconds(set);
  const time = seconds === null ? null : describeSeconds(seconds);
  if (set.weight === null) return time ?? `${set.reps} reps`;
  const kg = set.weight.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  return `${kg} kg × ${time ?? set.reps}`;
}

export function buildPlayerCard(input: PlayerCardInput): PlayerCardModel {
  const sessions = prepare(input);
  const sim = simulate(sessions);
  const day30 = addDaysYMD(input.todayDate, -30);
  const past = simulate(sessions.filter((s) => s.workout.date <= day30));

  const stats = Object.fromEntries(
    PLAYER_GROUPS.map((g) => {
      const s = sim.stats[g];
      return [
        g,
        {
          group: g,
          value: s.value,
          value30: past.stats[g].value,
          gauge: s.gauge,
          need: gaugeNeed(s.value),
          locked: s.locked,
          reserve: Math.floor(s.reserve),
          palier: palierOf(s),
        } satisfies PlayerStat,
      ];
    }),
  ) as Record<PlayerGroup, PlayerStat>;

  const day60 = addDaysYMD(input.todayDate, -60);
  // Attributs sur 20.
  const day56 = addDaysYMD(input.todayDate, -56);
  const day28 = addDaysYMD(input.todayDate, -28);
  const recent = sessions.filter((s) => s.workout.date > day56);
  const perWeek = recent.length / 8;
  const sets28 = sessions
    .filter((s) => s.workout.date > day28 && s.muscu)
    .reduce((n, s) => n + s.exercises.reduce((m, e) => m + e.sets, 0), 0);
  const recordSessions56 = new Set(sim.recordDates.filter((r) => r.date > day56).map((r) => r.date))
    .size;
  const courseMin28 = sessions
    .filter((s) => s.workout.date > day28 && !s.muscu)
    .reduce((n, s) => n + s.courseMinutes, 0);
  const lastRecord = sim.recordDates[sim.recordDates.length - 1] ?? null;
  const attributes: Attribute[] = [
    {
      key: "regularite",
      label: "Régularité",
      value: clamp20((perWeek * 20) / 6),
      detail: `${perWeek.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} séances par semaine sur 8 semaines`,
    },
    {
      key: "volume",
      label: "Volume",
      value: clamp20(sets28 / 4 / 5),
      detail: `${Math.round(sets28 / 4)} séries par semaine sur 4 semaines`,
    },
    {
      key: "progression",
      label: "Progression",
      value: clamp20(recordSessions56 * 2.5),
      detail: `${recordSessions56} séance${recordSessions56 > 1 ? "s" : ""} avec un record en 8 semaines`,
    },
    {
      key: "endurance",
      label: "Endurance",
      value: clamp20(courseMin28 / 4 / 7.5),
      detail: `${Math.round(courseMin28 / 4)} min de cours par semaine sur 4 semaines`,
    },
  ];

  // Points fort et faible.
  const ordered = [...PLAYER_GROUPS].sort((a, b) => stats[b].value - stats[a].value);
  const hasData = sim.startDate !== null;
  const strongest = hasData ? ordered[0] : null;
  const weakest = hasData ? ordered[ordered.length - 1] : null;

  // Rapport de l'entraîneur.
  const report: ReportLine[] = [];
  if (recent.length > 0) {
    const perWeekFr = perWeek.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
    report.push(
      perWeek >= 4
        ? {
            tone: "ok",
            title: "Régularité d'élite.",
            detail: `${perWeekFr} séances par semaine sur les 8 dernières semaines.`,
          }
        : {
            tone: "warn",
            title: "Régularité à reconstruire.",
            detail: `${perWeekFr} séance${perWeek >= 2 ? "s" : ""} par semaine sur les 8 dernières semaines.`,
          },
    );
  }
  // Séances recopiées : la plus longue série en cours de séances identiques du même nom.
  const streaks = new Map<string, { name: string; count: number; last: string; sig: string }>();
  for (const s of sessions) {
    if (!s.muscu || s.exercises.length === 0) continue;
    const k = normalize(s.workout.name ?? "");
    if (!k) continue;
    const sig = s.exercises.map((e) => e.signature).join("|");
    const cur = streaks.get(k);
    if (cur && cur.sig === sig) cur.count += 1;
    else
      streaks.set(k, {
        name: (s.workout.name ?? "").trim(),
        count: 1,
        last: s.workout.date,
        sig,
      });
    streaks.get(k)!.last = s.workout.date;
  }
  const worst = [...streaks.values()]
    .filter((x) => x.count >= 3)
    .sort((a, b) => b.count - a.count)[0];
  if (worst) {
    report.push({
      tone: "warn",
      title: `${worst.name} à l'identique ${worst.count} fois de suite.`,
      detail: "Mêmes charges, mêmes répétitions : ton fantôme ne peut pas perdre.",
    });
  }
  if (weakest && hasData) {
    const muscu60 = sessions.filter(
      (s) =>
        s.muscu &&
        s.workout.date > day60 &&
        s.exercises.some((e) => e.group === weakest && e.sets > 0),
    ).length;
    report.push({
      tone: "warn",
      title: `Point faible : ${PLAYER_GROUP_NAMES[weakest].toLowerCase()} (${stats[weakest].value}).`,
      detail: `${muscu60} séance${muscu60 > 1 ? "s" : ""} de musculation dessus en 60 jours.`,
    });
  }
  if (lastRecord) {
    report.push({
      tone: lastRecord.date >= day28 ? "ok" : "warn",
      title: `Dernier record le ${formatDateFr(lastRecord.date)}.`,
      detail: lastRecord.exercise,
    });
  }

  const history = weekly(sim.history, input.todayDate);
  return {
    stats,
    sessionsCount: sessions.filter((x) => x.workout.date >= (sim.startDate ?? "9999")).length,
    stalled: stalledExercises(sessions, day28),
    plateau: longestPlateau(history),
    overall: overallOf(PLAYER_GROUPS.map((g) => stats[g].value)),
    overall30: overallOf(PLAYER_GROUPS.map((g) => stats[g].value30)),
    startDate: sim.startDate,
    history,
    attributes,
    report,
    strongest,
    weakest,
  };
}

/**
 * Les exercices bloqués depuis trois séances au moins, parmi ceux encore pratiqués, le plus long blocage
 * d'abord ; à égalité, le plus lourd. Exercice par exercice, pas séance par séance : une seule série en
 * moins rendait la séance « différente » et cachait 16 séances de tirage vertical à l'identique. Le
 * conseil qui en découle parle de répétitions : un exercice au temps n'y entre pas (le Pilote donne sa
 * marque).
 *
 * C'est la SEULE règle qui dise qu'un exercice stagne. Une seconde, sur la charge la plus lourde, disait
 * de baisser la charge d'un exercice pour lequel celle-ci demandait une répétition de plus (30/12/2026).
 */
function stalledExercises(sessions: readonly Session[], since: string): StalledExercise[] {
  const runs = new Map<string, { name: string; count: number; best: BestSet; last: string }>();
  for (const { exercises, workout } of sessions) {
    for (const { key, name, best } of exercises) {
      if (!best || heldSeconds(best) !== null) continue;
      // Une tenue notée « 1 répétition » (suspension à la barre) ne se fait pas deux fois de suite.
      if (best.weight === null && best.reps < 2) continue;
      const run = runs.get(key);
      const same = run && run.best.weight === best.weight && run.best.reps === best.reps;
      runs.set(key, { name, best, last: workout.date, count: same ? run.count + 1 : 1 });
    }
  }
  return [...runs]
    .filter(([, run]) => run.count >= 3 && run.last >= since)
    .sort(([, a], [, b]) => b.count - a.count || b.best.points - a.best.points)
    .map(([key, { name, count, best }]) => ({
      key,
      exerciseName: name,
      count,
      best,
      target: nextTarget(best),
    }));
}

/** La plus longue fenêtre où la note globale n'a presque pas bougé. */
function longestPlateau(
  history: ReadonlyArray<{ date: string; overall: number }>,
): { from: string; to: string; gain: number } | null {
  let best: { from: string; to: string; gain: number; len: number } | null = null;
  for (let i = 0; i < history.length; i++) {
    let j = i;
    while (j + 1 < history.length && history[j + 1].overall - history[i].overall <= 1.5) j++;
    const len = j - i;
    if (len >= 6 && (!best || len > best.len)) {
      best = {
        from: history[i].date,
        to: history[j].date,
        gain: history[j].overall - history[i].overall,
        len,
      };
    }
  }
  return best ? { from: best.from, to: best.to, gain: best.gain } : null;
}

/** Un point par semaine (le dernier état connu de chaque semaine) + aujourd'hui. */
function weekly(
  history: SimResult["history"],
  today: string,
): Array<{ date: string; overall: number }> {
  if (history.length === 0) return [];
  const out: Array<{ date: string; overall: number }> = [
    { date: history[0].date, overall: BASE_STAT },
  ];
  let cursor = addDaysYMD(history[0].date, 7);
  let i = 0;
  let last = BASE_STAT;
  while (cursor <= today) {
    while (i < history.length && history[i].date <= cursor) last = history[i++].overall;
    out.push({ date: cursor, overall: last });
    cursor = addDaysYMD(cursor, 7);
  }
  while (i < history.length) last = history[i++].overall;
  if (out[out.length - 1].date !== today) out.push({ date: today, overall: last });
  return out;
}

/** Score de la séance en cours sur un exercice, face à son fantôme (affichage en direct). */
export function liveDuel(
  current: ReadonlyArray<Effort & { weight: number | null; completed: boolean | null }>,
  ghostSets: ReadonlyArray<Effort & { weight: number | null }>,
): { me: BestSet | null; ghost: BestSet; target: BestSet; result: RoundResult | null } | null {
  const timed = current.some((set) => heldSeconds(set) !== null);
  const comparable = ghostSets.filter((set) => (heldSeconds(set) !== null) === timed);
  const ghost = bestSet(comparable, { requireCompleted: false });
  if (!ghost) return null;
  const me = bestSet(current);
  const result: RoundResult | null = me
    ? me.points > ghost.points
      ? "win"
      : me.points < ghost.points
        ? "loss"
        : "draw"
    : null;
  return { me, ghost, target: nextTarget(ghost), result };
}
