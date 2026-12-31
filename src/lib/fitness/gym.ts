/**
 * LA SALLE D'UNE SÉANCE.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro couleur).
 *
 * ── Le constat (production, 31/12/2026) ──
 * 47 séances sur 52 depuis octobre ne disent pas où elles ont été faites : une séance sauvegardée démarrait sans
 * salle, et rien ne permettait de l'ajouter ensuite. Les records par salle ne veulent rien dire sans elle.
 *
 * ── La règle ──
 * Une séance qui démarre sans dire où prend la salle habituelle : celle de la même séance, sinon la dernière
 * notée, sur deux mois. Elle se corrige d'un toucher, et la correction sert aux suivantes.
 */

import { addDaysYMD } from "@/lib/dates";
import { GYMS } from "@/lib/fitness/config";
import { isCountedWorkout, type WorkoutLike } from "@/lib/fitness/weeklyPlan";

/** Au-delà, une salle notée ne dit plus où il s'entraîne. */
const SEEN_DAYS = 56;

interface PlacedWorkout extends WorkoutLike {
  name?: string | null;
  gym_location?: string | null;
  created_at?: string | null;
}

/** Une vraie salle, ou `null` : « Salle inconnue » et « Apple Health » n'en sont pas. */
export const knownGym = (gym: string | null | undefined): string | null =>
  (GYMS as readonly (string | null | undefined)[]).includes(gym) ? gym! : null;

const nameKey = (name: string | null | undefined) => (name ?? "").trim().toLocaleLowerCase("fr-FR");
const latestFirst = (a: PlacedWorkout, b: PlacedWorkout) =>
  b.date.localeCompare(a.date) || (b.created_at ?? "").localeCompare(a.created_at ?? "");

/** La salle probable d'une séance nommée `name`, le jour `date` ; `null` quand rien ne le dit. */
export function usualGym(
  workouts: readonly PlacedWorkout[],
  name: string,
  date: string,
): string | null {
  const since = addDaysYMD(date, -SEEN_DAYS);
  const placed = workouts
    .filter((w) => isCountedWorkout(w) && w.date >= since && w.date <= date)
    .filter((w) => knownGym(w.gym_location))
    .sort(latestFirst);
  const same = placed.find((w) => nameKey(w.name) === nameKey(name));
  return knownGym((same ?? placed[0])?.gym_location);
}
