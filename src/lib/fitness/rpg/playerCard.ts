/**
 * LA CARTE JOUEUR — LA RÈGLE, EN PUR (choix de Nathan, 15/12/2026).
 *
 * Logique PURE (zéro React, zéro Supabase, zéro couleur). Trois écrans la lisent :
 *  - la carte de l'Accueil (note globale, 6 stats, radar, « Prochain +1 ») ;
 *  - la fiche de la page Progression (attributs sur 20, courbe, rapport de l'entraîneur) ;
 *  - le combat contre le fantôme en fin de séance (et le fantôme affiché pendant la séance).
 *
 * ── Les points ──
 * Points d'une série = 1RM estimé (Epley, `estimate1RM`) × 10. 60 kg × 10 → 800 pts ;
 * 60 kg × 11 → 820 pts. Au poids du corps (charge vide) : répétitions × 10. Les points ne se
 * comparent QU'au sein d'un même exercice (un round), jamais entre deux exercices.
 *
 * ── Le farm et les paliers ──
 * Chaque groupe (PEC, DOS, ÉPA, BRA, JAM, ABS) part de `BASE_STAT` à la première séance retenue
 * (jamais avant le 01/02/2026). Chaque série validée remplit la jauge de son groupe ; un cours
 * (Lagree…) remplit `COURSE_GAUGE_POINTS` dans chaque groupe de ses zones. Jauge pleine = +1.
 * Tous les 10 points (50, 60, 70…), un PALIER : le +1 suivant n'arrive qu'à la séance où l'on bat
 * une marque du groupe (le meilleur score de points d'un exercice de ce groupe). Un cours ne
 * mesure rien : il remplit, il ne perce jamais. Une stat ne baisse jamais.
 *
 * ── Le combat ──
 * Une séance de musculation affronte la précédente séance terminée du MÊME nom (son fantôme).
 * Chaque exercice présent des deux côtés est un round : meilleur score de points contre meilleur
 * score de points. Plus de rounds gagnés que perdus = victoire ; l'inverse = défaite ; sinon nul.
 */

import { estimate1RM } from "@/lib/fitness/strength";
import { normalize } from "@/lib/fitness/exerciseCatalog";
import { identityKey } from "@/lib/fitness/recentExercises";
import { addDaysYMD } from "@/lib/dates";
import {
  STRENGTH_FLOOR_DATE,
  groupForCategory,
  groupFromName,
  type StrengthGroup,
} from "@/lib/fitness/rpg/strengthCard";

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
  "rollout",
  "roll out",
  "russian twist",
  "obliques",
];

export function playerGroupFor(
  name: string,
  category: string | null | undefined,
): PlayerGroup | null {
  if (category && normalize(category).startsWith("abdo")) return "abdos";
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
export const MAX_STAT = 99;
export const PALIER_EVERY = 10;
export const COURSE_GAUGE_POINTS = 10;

/** Séries nécessaires pour passer de `value` à `value + 1`. */
export function gaugeNeed(value: number): number {
  return Math.max(1, Math.ceil(4 + (value - BASE_STAT) * 0.35));
}

export function isPalier(value: number): boolean {
  return value % PALIER_EVERY === 0 && value < MAX_STAT;
}

// ── Points ──────────────────────────────────────────────────────────────

/** Points d'une série ; `null` si elle n'est pas exploitable. */
export function setPoints(
  weight: number | null | undefined,
  reps: number | null | undefined,
): number | null {
  if (typeof reps !== "number" || !Number.isFinite(reps) || reps <= 0) return null;
  if (typeof weight === "number" && Number.isFinite(weight) && weight > 0) {
    const orm = estimate1RM(weight, reps);
    return orm === null ? null : Math.round(orm * 10);
  }
  return Math.round(reps * 10);
}

export interface BestSet {
  points: number;
  weight: number | null;
  reps: number;
}

/** Meilleure série validée (le plus de points ; à égalité, la plus lourde). */
export function bestSet(
  sets: ReadonlyArray<{ reps: number | null; weight: number | null; completed?: boolean | null }>,
  { requireCompleted = true }: { requireCompleted?: boolean } = {},
): BestSet | null {
  let best: BestSet | null = null;
  for (const s of sets) {
    if (requireCompleted && s.completed !== true) continue;
    const p = setPoints(s.weight, s.reps);
    if (p === null) continue;
    const w = typeof s.weight === "number" && s.weight > 0 ? s.weight : null;
    if (!best || p > best.points || (p === best.points && (w ?? 0) > (best.weight ?? 0))) {
      best = { points: p, weight: w, reps: s.reps as number };
    }
  }
  return best;
}

/** La marque à battre : même charge, une répétition de plus. */
export function nextTarget(best: BestSet): BestSet {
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

export interface PlayerExercise {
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
  const setsByExercise = new Map<string, PlayerSet[]>();
  for (const s of input.sets) {
    const list = setsByExercise.get(s.exercise_id);
    if (list) list.push(s);
    else setsByExercise.set(s.exercise_id, [s]);
  }
  const exByWorkout = new Map<string, SessionExercise[]>();
  for (const ex of input.exercises) {
    const w = byWorkout.get(ex.workout_id);
    if (!w || !isMuscu(w) || !ex.name?.trim()) continue;
    const refId = ex.exercise_reference_id ?? null;
    const sets = (setsByExercise.get(ex.id) ?? [])
      .filter((s) => s.completed === true && typeof s.reps === "number" && s.reps > 0)
      .sort((a, b) => (a.set_number ?? 0) - (b.set_number ?? 0));
    const key = identityKey({ name: ex.name, exercise_reference_id: refId });
    const entry: SessionExercise = {
      key,
      name: ex.name.trim(),
      group: playerGroupFor(ex.name, refId ? input.categoryByReferenceId.get(refId) : null),
      position: ex.position ?? 0,
      sets: sets.length,
      best: bestSet(sets),
      signature: `${key}:${sets.map((s) => `${s.weight ?? 0}x${s.reps}`).join(",")}`,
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
  /** Jauge pleine, en attente d'une marque battue. */
  locked: boolean;
  /** Date (yyyy-MM-dd) à laquelle le palier a été atteint. */
  lockedSince: string | null;
}

interface SimStat {
  value: number;
  gauge: number;
  locked: boolean;
  lockedSince: string | null;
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
      date: string;
      count: number;
      lastDate: string;
    }
  >;
  startDate: string | null;
}

function emptyStats(): Record<PlayerGroup, SimStat> {
  return Object.fromEntries(
    PLAYER_GROUPS.map((g) => [g, { value: BASE_STAT, gauge: 0, locked: false, lockedSince: null }]),
  ) as Record<PlayerGroup, SimStat>;
}

export function overallOf(values: readonly number[]): number {
  if (values.length === 0) return BASE_STAT;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

function feed(stat: SimStat, points: number, date: string) {
  if (stat.locked || stat.value >= MAX_STAT) {
    stat.gauge = gaugeNeed(stat.value);
    return;
  }
  stat.gauge += points;
  while (!stat.locked && stat.value < MAX_STAT && stat.gauge >= gaugeNeed(stat.value)) {
    stat.gauge -= gaugeNeed(stat.value);
    stat.value += 1;
    if (isPalier(stat.value)) {
      stat.locked = true;
      stat.lockedSince = date;
      stat.gauge = gaugeNeed(stat.value);
    }
  }
  if (stat.value >= MAX_STAT) stat.gauge = 0;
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
        if (prev && ex.best.points > prev.best.points) {
          recordGroups.add(ex.group);
          recordDates.push({ date, group: ex.group, exercise: ex.name });
        }
        if (!prev) {
          bestByKey.set(ex.key, {
            best: ex.best,
            name: ex.name,
            group: ex.group,
            date,
            count: 1,
            lastDate: date,
          });
        } else {
          prev.count += 1;
          prev.lastDate = date;
          prev.name = ex.name;
          if (ex.best.points > prev.best.points) {
            prev.best = ex.best;
            prev.date = date;
          }
        }
      }
    } else {
      for (const g of s.courseGroups)
        fedPoints.set(g, (fedPoints.get(g) ?? 0) + COURSE_GAUGE_POINTS);
    }
    if (fedPoints.size === 0) continue;
    startDate ??= date;

    // La marque battue perce d'abord le palier, puis les séries remplissent.
    for (const g of recordGroups) {
      const st = stats[g];
      if (st.locked) {
        st.locked = false;
        st.lockedSince = null;
        st.value += 1;
        st.gauge = 0;
      }
    }
    for (const [g, pts] of fedPoints) feed(stats[g], pts, date);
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

export type RoundResult = "win" | "draw" | "loss";
export type FightResult = "V" | "N" | "D";

export interface FightRound {
  name: string;
  group: PlayerGroup | null;
  me: BestSet & { sets: number };
  ghost: BestSet & { sets: number };
  result: RoundResult;
}

export interface Fight {
  workoutId: string;
  date: string;
  name: string;
  ghostWorkoutId: string;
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
    rounds.push({
      name: ex.name,
      group: ex.group,
      me: { ...ex.best, sets: ex.sets },
      ghost: { ...g.best, sets: g.sets },
      result,
    });
  }
  if (rounds.length === 0) return null;
  const wins = rounds.filter((r) => r.result === "win").length;
  const losses = rounds.filter((r) => r.result === "loss").length;
  return {
    workoutId: session.workout.id,
    date: session.workout.date,
    name: (session.workout.name ?? "").trim(),
    ghostWorkoutId: ghost.workout.id,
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
  /** Palier percé pendant cette séance. */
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
    gaugeAfter: after[g].gauge,
    needAfter: gaugeNeed(after[g].value),
    lockedAfter: after[g].locked,
  }));
}

// ── La carte complète ───────────────────────────────────────────────────

export interface NextUp {
  group: PlayerGroup;
  kind: "beat" | "farm" | "unmeasured";
  exerciseName?: string;
  target?: BestSet;
  record?: BestSet;
  setsLeft?: number;
}

export interface Attribute {
  key: "regularite" | "volume" | "progression" | "endurance";
  label: string;
  value: number;
  detail: string;
}

export interface ReportLine {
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
  nextUps: NextUp[];
  attributes: Attribute[];
  report: ReportLine[];
  palmares: {
    wins: number;
    draws: number;
    losses: number;
    recent: FightResult[];
    lastWinDate: string | null;
  };
  strongest: PlayerGroup | null;
  weakest: PlayerGroup | null;
  /** Séances retenues depuis le départ de la carte (musculation et cours). */
  sessionsCount: number;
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

export function formatKgRepsFr(set: { weight: number | null; reps: number }): string {
  if (set.weight === null) return `${set.reps} reps`;
  return `${set.weight.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kg × ${set.reps}`;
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
          lockedSince: s.lockedSince,
        } satisfies PlayerStat,
      ];
    }),
  ) as Record<PlayerGroup, PlayerStat>;

  // Prochain +1 : la marque de l'exercice le plus pratiqué du groupe sur 60 jours.
  const day60 = addDaysYMD(input.todayDate, -60);
  const nextUps: NextUp[] = PLAYER_GROUPS.map((g): NextUp => {
    const st = stats[g];
    if (!st.locked) return { group: g, kind: "farm", setsLeft: Math.max(0, st.need - st.gauge) };
    let pick: { name: string; best: BestSet; count: number; lastDate: string } | null = null;
    // Le plus pratiqué sur 60 jours ; à défaut, le plus récent du groupe.
    const score = (b: { count: number; lastDate: string }) =>
      b.lastDate >= day60 ? 1e6 + b.count : 0;
    for (const b of sim.bestByKey.values()) {
      if (b.group !== g) continue;
      if (
        !pick ||
        score(b) > score(pick) ||
        (score(b) === score(pick) &&
          (b.lastDate > pick.lastDate || (b.lastDate === pick.lastDate && b.count > pick.count)))
      ) {
        pick = b;
      }
    }
    if (!pick) return { group: g, kind: "unmeasured" };
    return {
      group: g,
      kind: "beat",
      exerciseName: pick.name,
      record: pick.best,
      target: nextTarget(pick.best),
    };
  });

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

  // Palmarès.
  const fights = allFights(sessions);
  const lastWin = [...fights].reverse().find((f) => f.result === "V") ?? null;
  const palmares = {
    wins: fights.filter((f) => f.result === "V").length,
    draws: fights.filter((f) => f.result === "N").length,
    losses: fights.filter((f) => f.result === "D").length,
    recent: fights.slice(-32).map((f) => f.result),
    lastWinDate: lastWin ? lastWin.date : null,
  };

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
      streaks.set(k, { name: (s.workout.name ?? "").trim(), count: 1, last: s.workout.date, sig });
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
    plateau: longestPlateau(history),
    overall: overallOf(PLAYER_GROUPS.map((g) => stats[g].value)),
    overall30: overallOf(PLAYER_GROUPS.map((g) => stats[g].value30)),
    startDate: sim.startDate,
    history,
    nextUps,
    attributes,
    report,
    palmares,
    strongest,
    weakest,
  };
}

/** La plus longue fenêtre où la note globale n'a presque pas bougé. */
export function longestPlateau(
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
  current: ReadonlyArray<{ reps: number | null; weight: number | null; completed: boolean | null }>,
  ghostSets: ReadonlyArray<{ reps: number | null; weight: number | null }>,
): { me: BestSet | null; ghost: BestSet; target: BestSet; result: RoundResult | null } | null {
  const ghost = bestSet(ghostSets, { requireCompleted: false });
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
