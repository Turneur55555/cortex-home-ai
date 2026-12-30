/**
 * LE PROGRAMME D'UNE SÉANCE : CE QUE LA VUE EN LISTE DIT, EN PUR.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro IndexedDB, zéro couleur).
 *
 * Une ligne par exercice : ce qui est fait (sa meilleure série), ce qu'on fait (ses séries, la marque
 * à viser), ce qui reste. Et une heure de fin, tirée du rythme habituel puis de celui du jour.
 */

import type { PerformedSet } from "@/lib/fitness/doneSession";
import { describeLoad, describeSets, formatWeight, whenLabel } from "@/lib/fitness/pilot";
import { bestSet, liveDuel } from "@/lib/fitness/rpg/playerCard";
import { plausibleDurationMinutes } from "@/lib/fitness/sessionDuration";
import { describeSeconds, formatClock, heldSeconds, type Effort } from "@/lib/fitness/timedSets";

type LoadedSet = Effort & { weight: number | null };
type SessionSet = LoadedSet & { completed: boolean | null };

// ── Une série ───────────────────────────────────────────────────────────

/** Les deux chiffres d'une série : « 12,5 » et « 11 fois », « 10 » et « fois » au poids du corps. */
export function setFigures(set: PerformedSet): { main: string; detail: string } {
  const { weight, reps } = set;
  const seconds = heldSeconds(set);
  if (weight === 0 && reps !== null)
    return seconds === null
      ? { main: String(reps), detail: "fois" }
      : { main: formatClock(seconds), detail: "min" };
  return {
    main: weight === null || weight === 0 ? "?" : formatWeight(weight),
    detail:
      reps === null ? "à noter" : seconds === null ? `${reps} fois` : describeSeconds(seconds),
  };
}

/** « 22,5 × 11 », « 10 fois », « 24 × 1 min » : une série, sans unité de poids. */
function shortSet(set: { weight: number | null; reps: number } & Effort): string {
  const seconds = heldSeconds(set);
  const effort = seconds === null ? String(set.reps) : describeSeconds(seconds);
  if (set.weight !== null) return `${formatWeight(set.weight)} × ${effort}`;
  return seconds === null ? `${effort} fois` : effort;
}

// ── Un exercice ─────────────────────────────────────────────────────────

/** Ce qu'il reste à faire : « 3 × 10, 65 kg », « 2 × 10 » au poids du corps, « 1 série sur 3 ». */
export function remainingLine(sets: readonly SessionSet[]): string {
  if (sets.length === 0) return "Aucune série";
  const done = sets.filter((set) => set.completed).length;
  if (done > 0) return `${done} série${done > 1 ? "s" : ""} sur ${sets.length}`;
  const load = describeLoad(sets);
  return [describeSets(sets), ...(load && load !== "corps" ? [load] : [])].join(", ");
}

/** La meilleure série d'un exercice fini. */
export function bestLine(sets: readonly SessionSet[]): string | null {
  const best = bestSet(sets);
  return best && shortSet(best);
}

/** « Le 23 déc. : 12,5 × 10. Vise 11. » : la dernière fois, et ce qui fait mieux. */
export function markLine(
  sets: readonly SessionSet[],
  last: { date: string; sets: readonly LoadedSet[] } | null,
  today: string,
): { text: string; isBeaten: boolean } {
  const duel = last && liveDuel(sets, last.sets);
  if (!duel) return { text: "Première fois sur cet exercice.", isBeaten: false };
  const seen = `${whenLabel(last.date, today, "short")} : ${shortSet(duel.ghost)}.`;
  if (duel.result === "win") return { text: `${seen} Battu.`, isBeaten: true };
  const seconds = heldSeconds(duel.target);
  const aim = seconds === null ? duel.target.reps : describeSeconds(seconds);
  return { text: `${seen} Vise ${aim}.`, isBeaten: false };
}

// ── L'heure de fin ──────────────────────────────────────────────────────

interface PastSession {
  name: string;
  date: string;
  status: string;
  duration_minutes?: number | null;
  exercises?: ReadonlyArray<{
    exercise_sets?: ReadonlyArray<{ completed?: boolean | null }> | null;
  }> | null;
}

const PACE_SESSIONS = 5;
/** Une séance de deux séries ne dit rien du rythme d'une vraie. */
const MIN_SETS = 5;
const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("fr-FR") === b.trim().toLocaleLowerCase("fr-FR");

/** Combien de minutes par série, d'habitude : cette séance-là, sinon toutes. */
export function usualPace(past: readonly PastSession[], name: string): number | null {
  const paces = [...past]
    .filter((session) => session.status === "completed")
    .sort((a, b) => b.date.localeCompare(a.date))
    .flatMap((session) => {
      const minutes = plausibleDurationMinutes(session.duration_minutes);
      const sets = (session.exercises ?? [])
        .flatMap((exercise) => exercise.exercise_sets ?? [])
        .filter((set) => set.completed !== false).length;
      return minutes === null || sets < MIN_SETS ? [] : [{ session, pace: minutes / sets }];
    });
  const own = paces.filter(({ session }) => sameName(session.name, name));
  const recent = (own.length > 0 ? own : paces).slice(0, PACE_SESSIONS).map(({ pace }) => pace);
  return recent.sort((a, b) => a - b)[Math.floor(recent.length / 2)] ?? null;
}

/** L'habitude pèse autant que ce nombre de séries faites aujourd'hui. */
const USUAL_WEIGHT = 5;
/** Une séance laissée ouverte n'a pas un rythme de vingt minutes par série. */
const SLOWEST_PACE = 8;
const ROUNDING_MS = 5 * 60_000;

/**
 * L'heure de la dernière série, à cinq minutes près. L'habitude au départ, le rythme du jour ensuite ;
 * `null` quand rien ne permet de le dire, ou qu'il ne reste rien à faire.
 */
export function expectedEnd(input: {
  startedAt: string;
  now: number;
  done: number;
  total: number;
  pace: number | null;
}): Date | null {
  const { now, done, total, pace } = input;
  if (done >= total) return null;
  const elapsed = (now - Date.parse(input.startedAt)) / 60_000;
  const isLive = done > 0 && elapsed > 0 && elapsed / done <= SLOWEST_PACE;
  const usual = pace ?? (isLive && done >= USUAL_WEIGHT ? elapsed / done : null);
  if (usual === null) return null;
  const blended = isLive ? (usual * USUAL_WEIGHT + elapsed) / (USUAL_WEIGHT + done) : usual;
  const end = now + (total - done) * blended * 60_000;
  return new Date(Math.ceil(end / ROUNDING_MS) * ROUNDING_MS);
}

/** « 19 h », « 18 h 45 ». */
export function hourLabel(date: Date): string {
  const minutes = date.getMinutes();
  return `${date.getHours()} h${minutes === 0 ? "" : ` ${String(minutes).padStart(2, "0")}`}`;
}
