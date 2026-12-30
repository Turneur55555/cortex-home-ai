/**
 * LE PILOTE — UNE SÉRIE À LA FOIS : LA RÈGLE, EN PUR.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro IndexedDB, zéro couleur).
 *
 * Le Pilote ne montre qu'une série : la suivante. Tout ce qui décide de « la suivante », de ce
 * qu'on y propose et de ce qu'on en dit vit ici ; l'écran (`components/fitness/pilot/`) affiche.
 *
 * ── Un seul objectif par série ──
 * L'écran d'avant en montrait quatre à la fois (points du fantôme, marque à battre, palier
 * suivant, charge préremplie). Ici une phrase, tirée de l'historique : ce qui a été fait, et le plus
 * petit pas qui fait mieux. Jamais une charge à soulever « parce que l'app le dit ».
 *
 * ── Des chiffres vrais ──
 * 18 séances sur 38 étaient des copies exactes de la précédente (mesuré le 25/12/2026). Le Pilote
 * propose les valeurs de la dernière fois, puis demande pendant le repos ce qui a VRAIMENT été fait.
 */

import type { PerformedSet } from "@/lib/fitness/doneSession";
import { bestSet, setPoints } from "@/lib/fitness/rpg/playerCard";
import { lastKnownLoad, type PastPerformance } from "@/lib/fitness/startingSets";
import {
  HOLD_STEP,
  describeSeconds,
  effortChange,
  effortOf,
  heldSeconds,
  type Effort,
} from "@/lib/fitness/timedSets";
import { DAY_NAMES, isoDayOf } from "@/lib/fitness/weeklyPlan";

// ── Le déroulé ──────────────────────────────────────────────────────────

interface PilotSet extends Effort {
  id: string;
  set_number: number;
  weight: number | null;
  completed: boolean;
}

/** Un exercice de la séance en cours (`ActiveExercise` s'y range tel quel). */
interface PilotExercise {
  id: string;
  exercise_sets: readonly PilotSet[];
}

export interface PilotStep<E extends PilotExercise> {
  exercise: E;
  exerciseIndex: number;
  set: E["exercise_sets"][number];
  setIndex: number;
}

export function setsInOrder<S extends { set_number: number }>(sets: readonly S[]): S[] {
  return [...sets].sort((a, b) => a.set_number - b.set_number);
}

const isOpen = (exercise: PilotExercise) => exercise.exercise_sets.some((s) => !s.completed);
const isStarted = (exercise: PilotExercise) => exercise.exercise_sets.some((s) => s.completed);

/**
 * La série à faire. On finit l'exercice en cours, puis on avance dans l'ordre ; un exercice sauté
 * revient à la fin. `currentExerciseId` est l'exercice où se trouve le joueur ; sans lui (reprise
 * après un rechargement), c'est celui qui est commencé et pas fini. `null` : tout est validé.
 */
export function nextStep<E extends PilotExercise>(
  exercises: readonly E[],
  currentExerciseId: string | null = null,
): PilotStep<E> | null {
  const current = exercises.findIndex((e) => e.id === currentExerciseId);
  const resumed = exercises.findIndex((e) => isStarted(e) && isOpen(e));
  const from = current >= 0 ? current : Math.max(0, resumed);
  for (let offset = 0; offset < exercises.length; offset += 1) {
    const exerciseIndex = (from + offset) % exercises.length;
    const exercise = exercises[exerciseIndex];
    const sets = setsInOrder(exercise.exercise_sets);
    const setIndex = sets.findIndex((s) => !s.completed);
    if (setIndex >= 0) return { exercise, exerciseIndex, set: sets[setIndex], setIndex };
  }
  return null;
}

/** La dernière série validée d'un exercice : celle dont le repos est en cours. */
export function lastDoneStep<E extends PilotExercise>(
  exercises: readonly E[],
  exerciseId: string | null,
): PilotStep<E> | null {
  const exerciseIndex = exercises.findIndex((e) => e.id === exerciseId);
  if (exerciseIndex < 0) return null;
  const exercise = exercises[exerciseIndex];
  const sets = setsInOrder(exercise.exercise_sets);
  const [set] = sets.filter((s) => s.completed).slice(-1);
  return set ? { exercise, exerciseIndex, set, setIndex: sets.indexOf(set) } : null;
}

export function sessionProgress(exercises: readonly PilotExercise[]): {
  done: number;
  total: number;
} {
  const sets = exercises.flatMap((e) => e.exercise_sets);
  return { done: sets.filter((s) => s.completed).length, total: sets.length };
}

/** Au-delà, un exercice n'a pas été créé au démarrage : il a été ajouté en route. */
const STARTED_TOGETHER_MS = 5_000;

/**
 * La séance avait-elle un programme ? Démarrée d'un modèle, ou refaite, elle crée tous ses
 * exercices d'un coup : le dernier validé, elle est finie. Construite en route, elle n'est finie
 * que quand le joueur le dit, et ne se close donc jamais toute seule.
 */
export function isPlannedSession(exercises: ReadonlyArray<{ created_at: string }>): boolean {
  const times = exercises.map((e) => Date.parse(e.created_at));
  return times.length > 1 && Math.max(...times) - Math.min(...times) <= STARTED_TOGETHER_MS;
}

// ── Les valeurs proposées ───────────────────────────────────────────────

/**
 * Ce que l'écran propose pour cette série. Les valeurs préparées (la dernière fois), sauf si la
 * charge vient de changer : passé de 80 à 82,5 sur la première série, la deuxième propose 82,5 —
 * à condition que les deux aient été prévues à la même charge (une pyramide reste une pyramide).
 * Passé au temps (ou aux répétitions) sur une série, l'exercice y reste sur les suivantes.
 */
export function proposedValues<E extends PilotExercise>(
  { exercise, set, setIndex }: PilotStep<E>,
  past: readonly PastPerformance[],
): PerformedSet {
  const planned = set.weight ?? lastKnownLoad(past, setIndex);
  const previous = setIndex > 0 ? setsInOrder(exercise.exercise_sets)[setIndex - 1] : null;
  if (!previous?.completed) return { ...effortOf(set), weight: planned };
  const follows = planned === null || lastKnownLoad(past, setIndex - 1) === planned;
  const sameKind = (heldSeconds(set) === null) === (heldSeconds(previous) === null);
  return {
    ...effortOf(set.reps === null || !sameKind ? previous : set),
    weight: follows ? (previous.weight ?? planned) : planned,
  };
}

/** Toutes les séries d'un exercice, dans l'ordre : ce qui est fait, puis ce que chacune proposera. */
export function proposedSets(
  exercise: PilotExercise,
  past: readonly PastPerformance[],
): PerformedSet[] {
  const sets = setsInOrder(exercise.exercise_sets);
  const values: PerformedSet[] = [];
  for (const [setIndex, set] of sets.entries()) {
    const before = sets.map((s, i) => (i < setIndex ? { ...s, ...values[i], completed: true } : s));
    const step = {
      exercise: { ...exercise, exercise_sets: before },
      exerciseIndex: 0,
      set,
      setIndex,
    };
    values.push(
      set.completed ? { ...effortOf(set), weight: set.weight } : proposedValues(step, past),
    );
  }
  return values;
}

/** Ce qu'il faut écrire pour que la série porte ces valeurs : ce qui change, rien d'autre. */
export function setChange(set: PerformedSet, values: PerformedSet): Partial<PerformedSet> {
  return {
    ...effortChange(set, values),
    ...(values.weight !== set.weight && { weight: values.weight }),
  };
}

/** Le pas des boutons − et +, en kilos. Une charge hors de ce pas (6,8 kg) se saisit au clavier. */
const WEIGHT_STEP = 2.5;
const MAX_WEIGHT = 999;
const MAX_REPS = 999;

export function stepWeight(weight: number | null, direction: 1 | -1): number {
  const next = Math.round(((weight ?? 0) + direction * WEIGHT_STEP) * 100) / 100;
  return Math.min(MAX_WEIGHT, Math.max(0, next));
}

export function stepReps(reps: number | null, direction: 1 | -1): number {
  return Math.min(MAX_REPS, Math.max(1, (reps ?? 0) + direction));
}

/** « Combien de reps, en vrai ? » — une de moins, prévu, une ou deux de plus. */
export function repChoices(planned: number): number[] {
  const first = Math.max(1, planned - 1);
  return [first, first + 1, first + 2, first + 3];
}

// ── Ce qu'on en dit ─────────────────────────────────────────────────────

export function formatWeight(kg: number): string {
  return kg.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
}

/** « 80 kg × 10 », « 24 kg × 1 min », « 10 au poids du corps », « 15 reps » (charge pas notée). */
export function describeSet(set: PerformedSet): string | null {
  const { weight, reps } = set;
  if (reps === null) return null;
  const seconds = heldSeconds(set);
  const effort = seconds === null ? String(reps) : describeSeconds(seconds);
  if (weight === null) return seconds === null ? `${reps} reps` : effort;
  return weight > 0 ? `${formatWeight(weight)} kg × ${effort}` : `${effort} au poids du corps`;
}

const DAY_MS = 86_400_000;

/** « Hier », « Jeudi », « Le 14 décembre » (« Le 14 déc. ») — quand cette série a été faite. */
export function whenLabel(date: string, today: string, month: "long" | "short" = "long"): string {
  const days = Math.round(
    (new Date(`${today}T12:00:00`).getTime() - new Date(`${date}T12:00:00`).getTime()) / DAY_MS,
  );
  if (days <= 0) return "Plus tôt aujourd'hui";
  if (days === 1) return "Hier";
  if (days < 7) return DAY_NAMES[isoDayOf(date)];
  return `Le ${dayMonth(date, month)}`;
}

/** « 14 décembre », « 1er déc. ». */
export function dayMonth(date: string, month: "long" | "short" = "long"): string {
  return new Date(`${date}T12:00:00`)
    .toLocaleDateString("fr-FR", { day: "numeric", month })
    .replace(/^1 /, "1er ");
}

export interface CoachLine {
  text: string;
  /** `beaten` : cette série fait mieux ; `goal` : ce qu'il faut viser ; `hint` : une indication. */
  tone: "beaten" | "goal" | "hint";
}

/** Au-delà, à charge plus légère, rattraper en répétitions n'est plus un pas : c'est un autre effort. */
const MAX_EXTRA_REPS = 5;

/** Le plus petit effort qui bat `best` à cette charge, s'il reste raisonnable : 11 (reps), 65 (s). */
function effortToBeat(
  best: { points: number; reps: number; duration_seconds?: number | null },
  weight: number | null,
): number | null {
  const seconds = heldSeconds(best);
  const step = seconds === null ? 1 : HOLD_STEP;
  for (
    let effort = step;
    effort <= (seconds ?? best.reps) + MAX_EXTRA_REPS * step;
    effort += step
  ) {
    const points = setPoints(weight, effort, seconds === null ? null : effort);
    if ((points ?? 0) > best.points) return effort;
  }
  return null;
}

type Performance = { sets: readonly PerformedSet[] };

/** Depuis combien de séances d'affilée la meilleure série est la même. */
export function plateau(past: readonly Performance[]): number {
  const best = past.map((p) => bestSet(p.sets, { requireCompleted: false }));
  const reference = best[0];
  if (!reference) return 0;
  const broken = best.findIndex(
    (b) =>
      b === null ||
      b.reps !== reference.reps ||
      b.weight !== reference.weight ||
      heldSeconds(b) !== heldSeconds(reference),
  );
  return broken < 0 ? best.length : broken;
}

/** À partir de combien de séances identiques on le dit. */
export const PLATEAU_SHOWN = 3;

/**
 * La phrase sous les chiffres. `past` : les séances passées de l'exercice, la plus récente
 * d'abord ; `today` : ses séries déjà validées dans la séance en cours. Une séance dont aucune
 * charge n'a été notée ne se compare à rien : on remonte à la précédente. Des secondes ne se
 * comparent pas non plus à des répétitions.
 */
export function coachLine(input: {
  draft: PerformedSet;
  past: readonly Performance[];
  today: readonly PerformedSet[];
  /** Cette série se fait au temps (`isTimedSet`). */
  timed?: boolean;
}): CoachLine {
  const { draft, timed = heldSeconds(draft) !== null } = input;
  const sameKind = (set: PerformedSet) => (heldSeconds(set) !== null) === timed;
  const today = input.today.filter(sameKind);
  const past = input.past
    .map(({ sets }) => ({ sets: sets.filter(sameKind) }))
    .filter(({ sets }) => sets.some((set) => set.weight !== null));
  if (draft.reps === null) {
    return {
      text: timed ? "Démarre : le chrono compte pour toi." : "Indique tes répétitions.",
      tone: "hint",
    };
  }

  const last = past.length > 0 ? bestSet(past[0].sets, { requireCompleted: false }) : null;
  if (!last) {
    return draft.weight === null
      ? { text: "Première fois. Trouve ta charge.", tone: "hint" }
      : {
          text:
            timed && input.past.length > 0
              ? "Première fois au temps."
              : "Première fois sur cet exercice.",
          tone: "hint",
        };
  }

  const points = setPoints(draft.weight, draft.reps, heldSeconds(draft)) ?? 0;
  const record = Math.max(
    ...past.map((p) => bestSet(p.sets, { requireCompleted: false })?.points ?? 0),
  );
  const done = bestSet(today, { requireCompleted: false })?.points ?? 0;

  if (points > Math.max(record, done)) return { text: "Record si tu la valides.", tone: "beaten" };
  if (points > Math.max(last.points, done)) {
    return { text: "Nouvelle marque si tu la valides.", tone: "beaten" };
  }
  if (done > last.points) return { text: "Déjà mieux que la dernière fois.", tone: "beaten" };

  const target = effortToBeat(last, draft.weight);
  if (target === null) return { text: "Ajoute du poids pour faire mieux.", tone: "goal" };
  const streak = plateau(past);
  if (streak >= PLATEAU_SHOWN && (draft.weight ?? 0) === (last.weight ?? 0)) {
    const reps = timed ? describeSeconds(heldSeconds(last) ?? 0) : last.reps;
    const unit = timed ? "" : " reps";
    const mark = last.weight === null ? `${reps}${unit}` : `${formatWeight(last.weight)} × ${reps}`;
    const aim = timed ? describeSeconds(target) : target;
    return { text: `${streak} séances à ${mark}. Vise ${aim}.`, tone: "goal" };
  }
  const aim = timed ? describeSeconds(target) : `${target} reps`;
  return { text: `Vise ${aim} pour faire mieux.`, tone: "goal" };
}

// ── Le profil de la séance ──────────────────────────────────────────────

/** Une barre basse reste visible : la série la plus légère d'une séance de tirage fait 5 kg sur 80. */
const LOWEST_BAR = 0.16;

/**
 * La silhouette de la séance : une barre par série, d'autant plus haute que la charge est lourde.
 * Au poids du corps, la charge est celle du joueur ; pas notée, la barre est la plus basse.
 */
export function setProfile(
  exercises: ReadonlyArray<{ sets: ReadonlyArray<{ weight: number | null }> }>,
  bodyweightKg: number,
): number[][] {
  const loads = exercises.map((e) =>
    e.sets.map(({ weight }) => (weight === 0 ? bodyweightKg : (weight ?? 0))),
  );
  const heaviest = Math.max(0, ...loads.flat());
  return loads.map((sets) =>
    sets.map((load) => (heaviest > 0 ? Math.max(LOWEST_BAR, load / heaviest) : LOWEST_BAR)),
  );
}

/** « 3 × 10 », « 3 × 8 à 12 », « 3 × 1 min », « 3 séries » — les séries d'un exercice, en trois mots. */
export function describeSets(sets: ReadonlyArray<Effort>): string {
  const times = sets.map(heldSeconds).filter((s): s is number => s !== null);
  if (times.length > 0 && times.length === sets.length) {
    const [short, long] = [Math.min(...times), Math.max(...times)].map(describeSeconds);
    return `${sets.length} × ${short === long ? short : `${short} à ${long}`}`;
  }
  const reps = sets.map((s) => s.reps).filter((r): r is number => r !== null);
  if (reps.length === 0) return `${sets.length} série${sets.length > 1 ? "s" : ""}`;
  const low = Math.min(...reps);
  const high = Math.max(...reps);
  return `${sets.length} × ${low === high ? low : `${low} à ${high}`}`;
}

/** « 80 kg », « 55 à 65 kg », « corps » — ou `null` quand la charge est inconnue. */
export function describeLoad(sets: ReadonlyArray<{ weight: number | null }>): string | null {
  const known = sets.map((s) => s.weight).filter((w): w is number => w !== null);
  if (known.length === 0) return null;
  const low = Math.min(...known);
  const high = Math.max(...known);
  if (high === 0) return "corps";
  return low === high || low === 0
    ? `${formatWeight(high)} kg`
    : `${formatWeight(low)} à ${formatWeight(high)} kg`;
}
