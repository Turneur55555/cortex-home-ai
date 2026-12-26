/**
 * COMPTER LES RÉPÉTITIONS D'UNE SÉRIE : LA RÈGLE, EN PUR.
 *
 * Logique PURE (zéro React, zéro caméra, zéro réseau, zéro couleur).
 *
 * ── Le principe ──
 * Chaque articulation suivie donne une mesure qui va et vient (`body.ts`). Un demi-tour assez ample
 * est retenu ; une répétition, c'est un demi-tour du côté de l'effort. Les répétitions d'une série
 * se ressemblent : même ampleur, même endroit, même rythme. S'installer, ranger la barre ou
 * marcher vers le téléphone ne leur ressemble pas, et ne compte donc pas.
 *
 * ── Un vote, pas un seul capteur ──
 * Un bras caché derrière une machine se trompe. Chaque mesure compte de son côté, et le nombre
 * retenu est celui sur lequel les mesures amples, régulières et bien vues s'accordent.
 *
 * ── Réglages ──
 * Mesurés sur de vraies séries filmées et comptées à la main (jeu de données MM-Fit), pas choisis
 * à l'œil. Résultats et méthode : `docs/architecture/camera-seance.md`.
 */

import {
  SIDES,
  readMeasure,
  shouldersOf,
  trunkLength,
  type Body,
  type Measure,
  type Side,
} from "@/lib/fitness/camera/body";

/** Le côté de l'effort : la mesure y est au plus bas (coude plié d'un tirage) ou au plus haut. */
export type Turn = "low" | "high";

export interface Follow {
  measure: Measure;
  turn: Turn;
}

// ── Réglages ────────────────────────────────────────────────────────────

/** En dessous, un va-et-vient est un tremblement, pas une répétition (degrés, ou bustes). */
const SMALLEST_MOVE: Record<Measure, number> = {
  elbow: 22,
  arm: 17,
  hip: 20,
  knee: 22,
  hand: 0.2,
  reach: 0.15,
  rise: 0.18,
  spread: 0.25,
};

/** Une mesure n'est lue que si ses points sont vus. */
const SURE = 0.5;
/** Images gardées pour écarter un point aberrant (médiane), puis lissage en millisecondes. */
const MEDIAN_OF = 5;
const SMOOTHING_MS = 80;
/** Sans image pendant ce temps, la mesure repart de zéro. */
const LOST_MS = 1200;
/** Part de l'ampleur à rebrousser pour qu'un demi-tour soit acquis. */
const TURN_SHARE = 0.4;
const FIRST_TURN_SHARE = 0.55;
/** Position tenue : la mesure bouge à peine pendant ce temps. C'est de là que part la répétition. */
const HELD_MS = 400;
const HELD_SHARE = 0.2;
/** Deux répétitions ne se suivent pas de plus près. */
const FASTEST_REP_MS = 550;

/** Ce qui se ressemble : ampleur, distance entre les corps (en bustes), taille à l'écran, rythme. */
const ALIKE = { smaller: 0.5, bigger: 1.8, apart: 0.5, zoom: 1.35, gap: 2.1 };
/** Les premières répétitions se suivent au même rythme ; les gestes de l'installation, non. */
const OPENING = { reps: 5, gap: 1.7, longest: 6500 };
/** Le silence qui annonce la fin d'une série, selon le rythme du joueur, puis le compte à rebours. */
const PAUSE = { base: 1500, periods: 1.6, min: 3500, max: 8000 };
const COUNTDOWN_MS = 3000;
/** Après un tel silence, le mouvement suivant ouvre une nouvelle série. Le compte reste affiché. */
const FORGET_MS = PAUSE.max + COUNTDOWN_MS;
/**
 * En dessous de cette part des répétitions prévues, rien ne se termine tout seul : c'est peut-être
 * l'installation, ou un essai à vide. Une série arrêtée bien plus tôt se valide à la main.
 */
const ENOUGH_SHARE = 0.6;
const FEWEST_REPS = 3;
/** Rien n'est prévu (première fois) : on compte sur une série courte. */
const SHORT_SET = 8;

// ── Outils ──────────────────────────────────────────────────────────────

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

/** Où est le corps à l'écran, et à quelle taille. */
interface Place {
  x: number;
  y: number;
  size: number;
}

interface Swing extends Place {
  time: number;
  amplitude: number;
}

const periodsOf = (run: readonly Swing[]) => run.slice(1).map((s, i) => s.time - run[i].time);

/** Les va-et-vient qui forment une série : ceux qui se ressemblent, sans les extrémités isolées. */
function runOf(swings: readonly Swing[]): Swing[] {
  const usual = median(swings.map((s) => s.amplitude));
  const size = median(swings.map((s) => s.size));
  const x = median(swings.map((s) => s.x));
  const y = median(swings.map((s) => s.y));
  const alike = swings.filter(
    (s) =>
      s.amplitude >= usual * ALIKE.smaller &&
      s.amplitude <= usual * ALIKE.bigger &&
      Math.hypot(s.x - x, s.y - y) < ALIKE.apart * size &&
      s.size < size * ALIKE.zoom &&
      s.size > size / ALIKE.zoom,
  );
  const gaps = periodsOf(alike);
  let from = 0;
  let to = alike.length;
  if (alike.length <= OPENING.reps) {
    const steady = Math.min(OPENING.longest, Math.min(...gaps) * OPENING.gap);
    gaps.forEach((gap, index) => {
      if (gap > steady) from = index + 1;
    });
    return alike.slice(from);
  }
  const longest = median(gaps) * ALIKE.gap;
  while (to - from > 3 && alike[from + 1].time - alike[from].time > longest) from += 1;
  while (to - from > 3 && alike[to - 1].time - alike[to - 2].time > longest) to -= 1;
  return alike.slice(from, to);
}

// ── Une mesure, d'un côté du corps ──────────────────────────────────────

interface Track extends Follow {
  side: Side;
  /** Certitude moyenne des points lus. */
  seen: number;
  at: number;
  recent: number[];
  value: number | null;
  trail: Array<{ value: number; time: number }>;
  /** La mesure monte (1), descend (-1), ou n'a pas encore bougé (0). */
  heading: -1 | 0 | 1;
  extreme: Place & { value: number; time: number };
  low: number;
  high: number;
  /** D'où part le mouvement en cours : le dernier demi-tour, ou la dernière position tenue. */
  origin: number;
  held: number | null;
  /** Les demi-tours du côté de l'effort, et ceux d'entre eux qui forment la série. */
  swings: Swing[];
  run: Swing[];
}

const newTrack = ({ measure, turn }: Follow, side: Side): Track => ({
  measure,
  turn,
  side,
  seen: 0,
  at: 0,
  recent: [],
  value: null,
  trail: [],
  heading: 0,
  extreme: { value: 0, time: 0, x: 0, y: 0, size: 1 },
  low: Infinity,
  high: -Infinity,
  origin: 0,
  held: null,
  swings: [],
  run: [],
});

/** Médiane des dernières images, puis lissage : un point qui saute ne fait pas une répétition. */
function smooth(track: Track, raw: number, time: number): number {
  const elapsed = time - track.at;
  track.at = time;
  if (elapsed > LOST_MS) {
    track.recent = [];
    track.trail = [];
    track.value = null;
  }
  track.recent = [...track.recent, raw].slice(-MEDIAN_OF);
  const steady = median(track.recent);
  track.value =
    track.value === null
      ? steady
      : track.value + (steady - track.value) * (1 - Math.exp(-elapsed / SMOOTHING_MS));
  return track.value;
}

function isHeld(track: Track, value: number, time: number): boolean {
  track.trail = [...track.trail, { value, time }].filter((p) => time - p.time <= HELD_MS);
  const values = track.trail.map((p) => p.value);
  return (
    time - track.trail[0].time > HELD_MS * 0.7 &&
    Math.max(...values) - Math.min(...values) < SMALLEST_MOVE[track.measure] * HELD_SHARE
  );
}

/** Suit la mesure d'une image à l'autre, et retient les demi-tours du côté de l'effort. */
function follow(track: Track, raw: number, seen: number, time: number, place: Place): void {
  if (seen < SURE) return;
  track.seen += (seen - track.seen) * 0.1;
  const value = smooth(track, raw, time);
  if (isHeld(track, value, time)) track.held = value;

  const smallest = SMALLEST_MOVE[track.measure];
  const usual = track.run.length > 1 ? median(track.run.map((s) => s.amplitude)) : 0;
  const turnBack = Math.max(smallest * FIRST_TURN_SHARE, usual * TURN_SHARE);
  const mark = () => {
    track.extreme = { value, time, ...place };
  };

  if (track.heading === 0) {
    track.low = Math.min(track.low, value);
    track.high = Math.max(track.high, value);
    const up = value - track.low >= turnBack;
    if (up || track.high - value >= turnBack) {
      track.heading = up ? 1 : -1;
      track.origin = up ? track.low : track.high;
      mark();
    }
    return;
  }
  if ((value - track.extreme.value) * track.heading > 0) return mark();
  if ((track.extreme.value - value) * track.heading < turnBack) return;

  const turn: Turn = track.heading === 1 ? "high" : "low";
  const { value: reached, time: at, x, y, size } = track.extreme;
  const start =
    track.held !== null && Math.abs(reached - track.held) >= smallest ? track.held : track.origin;
  const amplitude = Math.abs(reached - start);
  const last = track.swings.at(-1);
  if (turn === track.turn && amplitude >= smallest && at - (last?.time ?? 0) > FASTEST_REP_MS) {
    const known = last && at - last.time <= FORGET_MS ? track.swings : [];
    track.swings = [...known, { time: at, amplitude, x, y, size }];
    track.run = runOf(track.swings);
  }
  track.origin = reached;
  track.held = null;
  track.heading = track.heading === 1 ? -1 : 1;
  mark();
}

/** Ce que vaut l'avis d'une mesure : ample, régulière, bien vue, et déjà un peu longue. */
function weightOf(track: Track): number {
  const amplitudes = track.run.map((s) => s.amplitude);
  if (amplitudes.length === 0) return 0;
  const usual = median(amplitudes);
  const irregular = median(amplitudes.map((a) => Math.abs(a - usual))) / usual;
  const ample = Math.min(3, usual / SMALLEST_MOVE[track.measure]);
  return (
    ample * Math.max(0.15, 1 - 2 * irregular) * track.seen * Math.min(1, amplitudes.length / 3)
  );
}

// ── La série ────────────────────────────────────────────────────────────

export interface SetView {
  reps: number;
  /** Le corps est assez visible pour compter cet exercice. */
  visible: boolean;
  /** Millisecondes avant de tenir la série pour finie ; `null` tant qu'elle peut continuer. */
  endsIn: number | null;
  finished: boolean;
}

export interface SetWatcher {
  /** Une image : le corps, ou `null` si personne n'est vu. `time` en millisecondes, croissant. */
  see: (body: Body | null, time: number) => SetView;
}

/**
 * Compte une série de l'exercice dont on suit ces mesures. Un compteur neuf à chaque série.
 * `planned` : les répétitions prévues, si on les connaît.
 */
export function watchSet(follows: readonly Follow[], planned: number | null = null): SetWatcher {
  const enough = Math.max(FEWEST_REPS, Math.ceil((planned ?? SHORT_SET) * ENOUGH_SHARE));
  const tracks = follows.flatMap((f) =>
    (f.measure === "spread" ? (["left"] as const) : SIDES).map((side) => newTrack(f, side)),
  );
  let trunk: number | null = null;
  let visible = false;
  let final: number | null = null;

  /** Le nombre sur lequel les mesures s'accordent, et quand la dernière répétition a eu lieu. */
  const count = () => {
    const newest = Math.max(0, ...tracks.map((t) => t.run.at(-1)?.time ?? 0));
    const voters = tracks
      .map((track) => ({ run: track.run, weight: weightOf(track) }))
      .filter(({ run }) => run.length > 0 && newest - run[run.length - 1].time < FORGET_MS);
    let reps = 0;
    let best = 0;
    for (const candidate of new Set(voters.map((v) => v.run.length))) {
      // Une mesure en avance ou en retard d'une répétition appuie à moitié : le compte n'oscille pas.
      const support = voters.reduce((sum, { run, weight }) => {
        const gap = Math.abs(run.length - candidate);
        return sum + (gap === 0 ? weight : gap === 1 ? weight / 2 : 0);
      }, 0);
      if (support > best) [reps, best] = [candidate, support];
    }
    const lastAt = Math.max(
      0,
      ...voters.filter((v) => v.run.length === reps).map((v) => v.run[v.run.length - 1].time),
    );
    return { reps, lastAt, period: median(voters.flatMap((v) => periodsOf(v.run))) };
  };

  return {
    see(body, time) {
      if (final !== null) {
        return { reps: final, visible, endsIn: 0, finished: true };
      }
      let read = 0;
      if (body) {
        const length = trunkLength(body);
        trunk = trunk === null ? length : trunk + (length - trunk) * 0.03;
        const { x, y } = shouldersOf(body);
        for (const track of tracks) {
          const { value, seen } = readMeasure(body, track.side, track.measure, trunk);
          if (seen >= SURE) read += 1;
          follow(track, value, seen, time, { x, y, size: trunk });
        }
      }
      visible = read > 0;
      const { reps, lastAt, period } = count();
      const pause = Math.min(PAUSE.max, Math.max(PAUSE.min, PAUSE.base + PAUSE.periods * period));
      const left = lastAt + pause + COUNTDOWN_MS - time;
      const isMoving = left > COUNTDOWN_MS;
      if (reps < enough || isMoving) {
        // S'asseoir, saisir la barre : un geste isolé, ou deux puis plus rien, n'est pas une série.
        const isSet = reps >= FEWEST_REPS || (reps > 1 && isMoving);
        return { reps: isSet ? reps : 0, visible, endsIn: null, finished: false };
      }
      if (left <= 0) final = reps;
      return { reps, visible, endsIn: Math.max(0, left), finished: left <= 0 };
    },
  };
}
