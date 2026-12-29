/**
 * LA COLLECTION D'EXERCICES, EN PUR : une carte par exercice déjà fait.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro couleur). Une carte se gagne avec une seule série ;
 * elle porte le record et le nombre de séances. Même départ que Progrès (`sessionsSinceStart`).
 */

import { familyOfExercise, type MuscleFamilyId, type WorkoutLike } from "./chronicles";
import { COURSES } from "./courses";
import { normalize } from "./exerciseCatalog";
import { sessionsSinceStart } from "./progress";
import { heldSeconds } from "./timedSets";
import { buildGroups } from "./workoutGrouping";

export interface DeckCard {
  /** Clé d'identité (`identityKey`), la même que celle des records. */
  key: string;
  name: string;
  /** Nombre de séances où l'exercice a été fait. */
  times: number;
  family: MuscleFamilyId | undefined;
  /** Le record : la charge, sinon les répétitions, sinon le temps tenu. `null` : rien n'est noté. */
  best: { value: string; unit: string } | null;
}

interface Tally {
  name: string;
  family: MuscleFamilyId | undefined;
  times: number;
  kg: number;
  reps: number;
  seconds: number;
}

function bestOf({ kg, reps, seconds }: Tally): DeckCard["best"] {
  if (kg > 0) {
    return { value: kg.toLocaleString("fr-FR", { maximumFractionDigits: 1 }), unit: "kg" };
  }
  if (seconds >= 60) {
    const rest = String(seconds % 60).padStart(2, "0");
    return { value: `${Math.floor(seconds / 60)}:${rest}`, unit: "min" };
  }
  if (seconds > 0) return { value: String(seconds), unit: "s" };
  return reps > 0 ? { value: String(reps), unit: "reps" } : null;
}

/** Un cours encadré (« Pilates Lagree Intense ») : ses blocs, d'« Échauffement » à « Retour au
 *  calme », ne sont pas des exercices. */
const isCourse = (workout: { name?: string | null }) =>
  Object.values(COURSES).some((course) =>
    normalize(workout.name ?? "").includes(normalize(course.name)),
  );

/** Les cartes gagnées, la plus jouée d'abord. */
export function buildDeck(
  workouts: readonly (WorkoutLike & { status?: string | null })[],
): DeckCard[] {
  const tallies = new Map<string, Tally>();
  for (const workout of sessionsSinceStart(workouts)) {
    if ((workout.discipline ?? "muscu") !== "muscu" || isCourse(workout)) continue;
    for (const group of buildGroups(workout.exercises ?? [])) {
      if (group.series.length === 0) continue;
      const row = workout.exercises?.find((e) => group.sourceIds.includes(e.id));
      const tally = tallies.get(group.key) ?? {
        name: group.name.trim(),
        family: familyOfExercise(group.name, row?.muscle_groups),
        times: 0,
        kg: 0,
        reps: 0,
        seconds: 0,
      };
      tally.times += 1;
      tally.kg = Math.max(tally.kg, group.maxWeight ?? 0);
      for (const set of group.series) {
        const held = heldSeconds(set);
        if (held === null) tally.reps = Math.max(tally.reps, set.reps ?? 0);
        else tally.seconds = Math.max(tally.seconds, held);
      }
      tallies.set(group.key, tally);
    }
  }
  return [...tallies]
    .map(([key, tally]) => ({
      key,
      name: tally.name,
      times: tally.times,
      family: tally.family,
      best: bestOf(tally),
    }))
    .sort((a, b) => b.times - a.times || a.name.localeCompare(b.name, "fr"));
}

/** Part de l'entraînement que le noyau doit couvrir. */
const CORE_SHARE = 0.8;
/** En dessous, « tes exercices habituels » ne veut encore rien dire. */
const CORE_MIN_CARDS = 10;

/** Le plus petit nombre d'exercices qui fait l'essentiel de l'entraînement, et la part exacte. */
export function deckCore(deck: readonly DeckCard[]): { count: number; percent: number } | null {
  if (deck.length < CORE_MIN_CARDS) return null;
  const total = deck.reduce((sum, card) => sum + card.times, 0);
  let covered = 0;
  for (const [index, card] of deck.entries()) {
    covered += card.times;
    if (covered / total >= CORE_SHARE) {
      return { count: index + 1, percent: Math.round((covered / total) * 100) };
    }
  }
  return null;
}

interface Searchable {
  name: string;
  group: string;
  /** Autres noms sous lesquels on peut le chercher. */
  keywords?: readonly string[];
}

/** Tous les mots, dans n'importe quel ordre : « haltere curl » trouve « Curl incliné haltères ». */
export function searchExercises<T extends Searchable>(items: readonly T[], query: string): T[] {
  const words = normalize(query).split(" ");
  return items.filter((item) => {
    const text = normalize([item.name, item.group, ...(item.keywords ?? [])].join(" "));
    return words.every((word) => text.includes(word));
  });
}
