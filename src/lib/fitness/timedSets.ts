/**
 * UNE SÉRIE AU TEMPS : LA RÈGLE, EN PUR.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro IndexedDB, zéro couleur).
 *
 * ── Le constat (production, 26/12/2026) ──
 * Un Farmer's Carry d'une minute s'est enregistré « 10 reps », une chaise de 45 secondes
 * « 1 rep » : une série ne savait compter que des répétitions.
 *
 * ── La règle ──
 * Une série au temps est UNE répétition, tenue `duration_seconds` secondes. `reps` y vaut donc
 * toujours 1 : ce qui compte des séries (clôture, jauge, objectif, XP du serveur) la compte sans
 * rien savoir du temps, et aucun tonnage ne multiplie une charge par des secondes.
 */

import { normalize } from "@/lib/fitness/exerciseCatalog";
import { libraryWork } from "@/lib/fitness/exerciseLibrary";

/** Ce qui a été fait dans une série, sans sa charge. */
export interface Effort {
  reps: number | null;
  /** Absent, `null` ou 0 : la série se compte en répétitions. */
  duration_seconds?: number | null;
}

type MaybeTimed = Pick<Effort, "duration_seconds">;

/** Les secondes tenues, ou `null` si la série se compte en répétitions. */
export function heldSeconds(set: MaybeTimed | null | undefined): number | null {
  const seconds = set?.duration_seconds;
  return typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

/** Une série tenue `seconds` secondes. */
export const heldFor = (seconds: number) => ({ reps: 1, duration_seconds: seconds });

/** L'effort d'une série, seul. Une série en répétitions ne porte aucune trace du temps. */
export function effortOf(set: Effort): Effort {
  const seconds = heldSeconds(set);
  return seconds === null ? { reps: set.reps } : { reps: set.reps, duration_seconds: seconds };
}

/** Ce qu'il faut écrire pour passer d'un effort à l'autre : revenir aux répétitions efface le temps. */
export function effortChange(from: Effort, to: Effort): Partial<Effort> {
  const seconds = heldSeconds(to);
  return {
    ...(to.reps !== from.reps && { reps: to.reps }),
    ...(seconds !== heldSeconds(from) && { duration_seconds: seconds }),
  };
}

/** Des exercices qui se tiennent ou se marchent… */
const HELD =
  /\b(farmers?|carry|chaise|wall sit|planche|plank|gainage|hollow|dead hang|isometr\w+|etirements?|stretch\w*|corde a sauter)\b/;
/** …sauf leurs variantes qui se comptent. */
const COUNTED = /\b(romaine|pompes?|push|tap|rotation|ecarte|lift|adducteur|pike|pikes)\b/;

/**
 * Sans aucun chiffre pour le dire, cet exercice se fait-il au temps ? Une simple proposition : le
 * premier temps, ou les premières répétitions, saisis tranchent pour toutes les fois suivantes.
 */
export function isHeldExercise(name: string): boolean {
  const work = libraryWork(name);
  if (work) return work.timed;
  const key = normalize(name);
  return HELD.test(key) && !COUNTED.test(key);
}

/** Cette série se fait-elle au temps ? */
export function isTimedSet(set: Effort, exerciseName: string): boolean {
  return heldSeconds(set) !== null || (set.reps === null && isHeldExercise(exerciseName));
}

// ── La saisie ───────────────────────────────────────────────────────────

/** Ce qu'on saisit d'un effort : ses répétitions, ou ses secondes. */
export type EffortField = "reps" | "time";
export const effortField = (timed: boolean): EffortField => (timed ? "time" : "reps");

/** Le pas des boutons − et +, et celui de la marque suivante. */
export const HOLD_STEP = 5;
const FIRST_HOLD = 30;
/** Une heure : au-delà, c'est une faute de frappe. */
export const MAX_HOLD = 3600;

export function stepHold(seconds: number | null, direction: 1 | -1): number {
  if (seconds === null) return FIRST_HOLD;
  return Math.min(MAX_HOLD, Math.max(HOLD_STEP, seconds + direction * HOLD_STEP));
}

/** « Combien de temps, en vrai ? » : un pas de moins, prévu, un ou deux pas de plus. */
export function holdChoices(planned: number): number[] {
  const first = planned > HOLD_STEP ? planned - HOLD_STEP : planned;
  return [0, 1, 2, 3].map((step) => first + step * HOLD_STEP);
}

/** Les chiffres du pavé, comme sur un minuteur : « 45 » → 45 s, « 130 » → 1 min 30, « 90 » → 90 s. */
export function parseHold(digits: string): number | null {
  if (!/^\d{1,4}$/.test(digits)) return null;
  const typed = Number(digits);
  const seconds = Math.floor(typed / 100) * 60 + (typed % 100);
  return seconds > 0 && seconds <= MAX_HOLD ? seconds : null;
}

// ── L'affichage ─────────────────────────────────────────────────────────

/** « 0:45 », « 1:30 ». */
export function formatClock(total: number): string {
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** « 45 s », « 1 min », « 1 min 30 ». */
export function describeSeconds(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes === 0) return `${seconds} s`;
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${String(seconds).padStart(2, "0")}`;
}

/** Ce qui se lit après la charge : « 10 », ou « 1 min 30 ». `null` : rien n'est noté. */
export function describeEffort(set: Effort): string | null {
  const seconds = heldSeconds(set);
  if (seconds !== null) return describeSeconds(seconds);
  return set.reps === null ? null : String(set.reps);
}
