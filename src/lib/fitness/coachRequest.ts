/**
 * « DIS-MOI CE QUE TU VEUX » : ce qu'on demande au coach quand aucune de ses cartes ne va.
 * La séance se compose dans `engines/composeSession.ts`, chargé seulement à ce moment-là.
 */

import { MUSCLE_META, type MuscleId } from "./muscleMapping";

interface MuscleChoice {
  id: string;
  label: string;
  /** « Dos prêt », « Épaules prêtes ». */
  ready: string;
  muscles: readonly MuscleId[];
}
const single = (id: MuscleId, ready = "prêts", label = MUSCLE_META[id].label): MuscleChoice => ({
  id,
  label,
  ready,
  muscles: [id],
});

/** Les groupes que l'edge `coach-workout` accepte, et les muscles qu'ils recouvrent. */
export const MUSCLE_CHOICES: readonly MuscleChoice[] = [
  single("pectoraux"),
  single("dos", "prêt"),
  single("epaules", "prêtes"),
  single("biceps"),
  single("triceps"),
  {
    id: "jambes",
    label: "Jambes",
    ready: "prêtes",
    muscles: ["quadriceps", "ischio", "fessiers"],
  },
  single("fessiers"),
  single("abdos", "prêts", "Abdos"),
];

export const MINUTE_CHOICES: readonly number[] = [20, 30, 45, 60, 90];

/** Le matériel d'une salle ; à la maison, il n'y a rien à demander. */
export const GYM_EQUIPMENT = [
  { value: "salle complète", label: "Toute la salle" },
  { value: "salle avec poulies", label: "Machines et poulies" },
] as const;
const HOME = "Maison";

export interface CoachRequest {
  /** Des `id` de `MUSCLE_CHOICES`, un au moins. */
  muscles: string[];
  minutes: number;
  /** Une des salles de `GYMS` ; `null` tant que rien ne dit laquelle. */
  gym: string | null;
  equipment: (typeof GYM_EQUIPMENT)[number]["value"];
}

export const isAtHome = ({ gym }: Pick<CoachRequest, "gym">) => gym === HOME;
