/**
 * L'ESCALIER D'UN EXERCICE : UNE MARCHE PAR CHARGE GAGNÉE, EN PUR.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro IndexedDB, zéro couleur).
 *
 * ── Une charge est gagnée quand on la refait ──
 * Une faute de frappe (25 kg notés entre deux séances à 5) ou un essai sans lendemain ne fait pas une marche :
 * il faut que la séance suivante la tienne aussi. Exceptions : la toute première séance, d'où l'on part, et la
 * dernière, qui n'a pas encore de suivante.
 *
 * ── Où l'on se tient ──
 * Sur la charge de la DERNIÈRE séance, même si on est monté plus haut avant : l'app ne montre pas un niveau qu'on
 * n'a plus. Redescendu entre deux marches, ou sous la première, cette charge a la sienne.
 *
 * ── Ce qui se compte ──
 * La charge la plus lourde de la séance. Au poids du corps, les répétitions ; au temps, les secondes.
 */

import type { PerformedSet } from "@/lib/fitness/performedSets";
import { dayMonth, formatWeight } from "@/lib/fitness/pilot";
import { HOLD_STEP, describeSeconds, heldSeconds } from "@/lib/fitness/timedSets";

/** Une séance où l'exercice a été fait. */
export interface Climb {
  date: string;
  sets: readonly PerformedSet[];
}

export type StairKind = "load" | "reps" | "time";

export interface Stair {
  value: number;
  /** La première fois qu'elle a été tenue. */
  date: string;
  /** Combien de séances y ont été faites, dans l'ordre ou non. */
  sessions: number;
}

export interface Stairs {
  kind: StairKind;
  /** De la plus basse à la plus haute. */
  steps: Stair[];
  /** La marche où l'on se tient. */
  current: number;
  /** La suivante, quand on peut la dire ; `null` sinon, ou si elle a déjà été montée. */
  next: number | null;
  /** Ce qui a changé entre la première et la dernière séance. */
  gain: number;
  /** La dernière séance où ce qui se compte a été noté : c'est elle qu'on cherche à battre. */
  last: Climb;
  /** Les jours où une marche a été gagnée. Partir n'est pas gagner. */
  gainedOn: string[];
}

const best = (sets: readonly PerformedSet[], of: (set: PerformedSet) => number | null) =>
  Math.max(0, ...sets.map((set) => of(set) ?? 0));

function kindOf(climbs: readonly Climb[]): StairKind {
  const sets = climbs.flatMap((climb) => climb.sets);
  if (sets.some((set) => (set.weight ?? 0) > 0)) return "load";
  return sets.some((set) => heldSeconds(set) !== null) ? "time" : "reps";
}

const valueOf: Record<StairKind, (sets: readonly PerformedSet[]) => number> = {
  load: (sets) => best(sets, (set) => set.weight),
  reps: (sets) => best(sets, (set) => set.reps),
  time: (sets) => best(sets, heldSeconds),
};

const isMultiple = (value: number, step: number) => Number.isInteger(value / step);

/**
 * La charge d'après. Une pile de cinq en cinq monte de cinq, une pile de 2,5 de 2,5 ; pour une charge en livres
 * converties (6,8 kg), l'app ne devine pas.
 */
function nextLoad(steps: readonly Stair[]): number | null {
  const known = steps.slice(-2).map(({ value }) => value);
  const top = known[known.length - 1];
  if (known.every((value) => isMultiple(value, 5)) && top >= 30) return top + 5;
  return known.every((value) => isMultiple(value, 2.5)) ? top + 2.5 : null;
}

/** `climbs` : de la plus ancienne à la plus récente. `null` : l'exercice n'a jamais été fait. */
export function buildStairs(climbs: readonly Climb[]): Stairs | null {
  const kind = kindOf(climbs);
  // Une séance dont la charge n'a pas été notée ne dit rien du niveau.
  const values = climbs
    .map((climb) => ({ climb, date: climb.date, value: valueOf[kind](climb.sets) }))
    .filter(({ value }) => value > 0);
  const last = values[values.length - 1];
  if (!last) return null;

  const steps: Stair[] = [];
  values.forEach(({ date, value }, i) => {
    const following = values[i + 1];
    const held = i === 0 || !following ? value : Math.min(value, following.value);
    if (steps.length === 0 || held > steps[steps.length - 1].value)
      steps.push({ value: held, date, sessions: 0 });
  });
  const gainedOn = steps.slice(1).map(({ date }) => date);
  if (!steps.some(({ value }) => value === last.value)) {
    const { value, date } = values.find((past) => past.value === last.value) ?? last;
    steps.push({ value, date, sessions: 0 });
    steps.sort((a, b) => a.value - b.value);
  }
  const levelOf = (value: number) =>
    Math.max(0, steps.filter((step) => step.value <= value).length - 1);
  for (const { value } of values) steps[levelOf(value)].sessions += 1;

  const current = levelOf(last.value);
  const top = steps[steps.length - 1].value;
  const next = kind === "load" ? nextLoad(steps) : top + (kind === "time" ? HOLD_STEP : 1);
  return {
    kind,
    steps,
    current,
    next: current === steps.length - 1 ? next : null,
    gain: Math.round((last.value - values[0].value) * 100) / 100,
    last: last.climb,
    gainedOn,
  };
}

/** « 15 kg », « 3 répétitions », « 1 min 30 ». */
export function stairAmount(kind: StairKind, value: number): string {
  if (kind === "time") return describeSeconds(value);
  if (kind === "load") return `${formatWeight(value)} kg`;
  return `${value} répétition${value > 1 ? "s" : ""}`;
}

const DAY_MS = 86_400_000;

/** « juin », « juin 2025 » quand c'est loin, « le 6 décembre » quand c'est récent. */
export function sinceLabel(date: string, today: string): string {
  const day = (ymd: string) => new Date(`${ymd}T12:00:00`);
  const age = (day(today).getTime() - day(date).getTime()) / DAY_MS;
  if (age < 28) return `le ${dayMonth(date)}`;
  return day(date).toLocaleDateString("fr-FR", {
    month: "long",
    ...(age > 330 && { year: "numeric" }),
  });
}

const TIMES = ["", "une", "deux", "trois", "quatre", "cinq", "six"];

/** « 85 × 10, trois fois », ou « 85 × 10, 85 × 9, 80 × 8 » quand les séries changent. */
export function describeSession(sets: readonly PerformedSet[]): string {
  const shorts = sets.flatMap((set) => {
    const seconds = heldSeconds(set);
    if (set.reps === null) return [];
    const effort = seconds === null ? String(set.reps) : describeSeconds(seconds);
    if ((set.weight ?? 0) > 0) return [`${formatWeight(set.weight ?? 0)} × ${effort}`];
    return [seconds === null ? `${effort} reps` : effort];
  });
  const isSame = shorts.every((short) => short === shorts[0]);
  if (!isSame) return shorts.join(", ");
  if (shorts.length < 2) return shorts[0] ?? "";
  return `${shorts[0]}, ${TIMES[shorts.length] ?? shorts.length} fois`;
}
