/**
 * L'IMAGE D'UNE SÉANCE : CE QU'ELLE DIT.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro couleur). Choix de Nathan sur maquette, 31/12/2026 : « la fiche »,
 * de la même famille que l'image de la semaine. Que des faits : ce qui manque n'y est pas.
 */

import { computeFamilyWork } from "@/lib/fitness/chronicles";
import { UNKNOWN_GYM } from "@/lib/fitness/config";
import { describeLoad, describeSets } from "@/lib/fitness/pilot";
import { plausibleDurationMinutes } from "@/lib/fitness/sessionDuration";
import { workoutTonnage } from "@/lib/fitness/strength";
import { longDayLabel } from "@/lib/fitness/todayCard";
import type { Heat, HeatedFamily } from "@/lib/fitness/weekBoard";
import { buildGroups, type ExerciseLike } from "@/lib/fitness/workoutGrouping";
import { capitalize } from "@/lib/utils";

export interface ShareableSession {
  id: string;
  name: string;
  date: string;
  gym_location?: string | null;
  duration_minutes?: number | null;
  discipline?: string | null;
  exercises?: ExerciseLike[] | null;
}

export interface SessionShareFacts {
  name: string;
  date: string;
  /** « Jeudi 31 décembre, On Air » : la salle seulement quand elle est connue. */
  when: string;
  volumeKg: number;
  sets: number;
  minutes: number | null;
  families: HeatedFamily[];
  exercises: { key: string; name: string; sets: string; load: string }[];
  /** Ceux qui ne tiennent pas dans l'image. */
  hidden: number;
}

const MAX_EXERCISES = 9;

/**
 * Le corps d'UNE séance : la famille la plus travaillée brille à fond, les autres à proportion. Les paliers d'une
 * semaine (`heatFamilies`) laisseraient presque toutes les séances dans l'ombre.
 */
function heatWithin(session: ShareableSession): HeatedFamily[] {
  const work = computeFamilyWork([session]);
  // Tout au poids du corps : ce sont les séries qui se comparent.
  const isLoaded = work.some(({ volume }) => volume > 0);
  const effort = (family: (typeof work)[number]) => (isLoaded ? family.volume : family.sets);
  const top = Math.max(1, ...work.map(effort));
  return work.map((family) => ({
    ...family,
    heat: (family.sets === 0 ? 0 : 1 + Math.round((effort(family) / top) * 3)) as Heat,
  }));
}

/** « 55 à 65 kg » ne tient pas à côté d'un nom : l'image garde la charge la plus lourde. */
const heaviestLoad = (sets: Parameters<typeof describeLoad>[0]) =>
  (describeLoad(sets) ?? "").replace(/^.* à /, "");

export function sessionShareFacts(session: ShareableSession): SessionShareFacts {
  const exercises = session.exercises ?? [];
  const groups = buildGroups(exercises);
  const day = longDayLabel(session.date);
  const gym = session.gym_location;
  // Une ligne de plus prendrait la place de « et 1 autre ».
  const shown = groups.length > MAX_EXERCISES ? MAX_EXERCISES - 1 : MAX_EXERCISES;
  return {
    name: session.name.trim() || "Séance",
    date: session.date,
    when: gym && gym !== UNKNOWN_GYM ? `${day}, ${gym}` : day,
    volumeKg: Math.round(workoutTonnage(exercises)),
    sets: groups.reduce((total, group) => total + group.totalSeries, 0),
    minutes: plausibleDurationMinutes(session.duration_minutes),
    families: heatWithin(session),
    exercises: groups.slice(0, shown).map(({ key, name, series }) => ({
      key,
      // Écrit ici, pas en CSS : `::first-letter` ne passe pas dans l'image exportée.
      name: capitalize(name),
      sets: describeSets(series),
      load: heaviestLoad(series),
    })),
    hidden: Math.max(0, groups.length - shown),
  };
}
