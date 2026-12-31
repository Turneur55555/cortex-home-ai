/**
 * LA DÉPENSE D'UNE SÉANCE : MET × poids × durée (Compendium of Physical Activities, Ainsworth).
 *
 * Logique PURE (zéro React, zéro Supabase, zéro couleur).
 *
 * Une seule estimation pour toute l'app : ce qui s'affiche sur une séance est ce qui compte dans les besoins de
 * la journée. Jusqu'au 31/12/2026, la page ne comptait que les secondes sous charge : près de cinq fois moins.
 */

/** Effort modéré : un cours, du cardio. */
const MODERATE_MET = 5;
/**
 * Musculation, repos entre séries compris : 5,0 (effort modéré) moins 1,0, la dépense de repos déjà comptée
 * dans le métabolisme de base.
 */
const STRENGTH_NET_MET = 4;
/** Au plus 3 minutes par série faite : une séance restée ouverte 600 minutes n'en a pas duré 600. */
const MAX_MINUTES_PER_SET = 3;
/** Vingt séries ne tiennent pas dans une minute : cochées d'un coup, elles n'ont pas de durée connue. */
const MIN_MINUTES_PER_SET = 0.5;
const DEFAULT_BODYWEIGHT_KG = 70;

type BodyWeight = number | null | undefined;

function burned(met: number, minutes: number, bodyWeightKg: BodyWeight): number {
  const known = typeof bodyWeightKg === "number" && bodyWeightKg > 0;
  return met * (known ? bodyWeightKg : DEFAULT_BODYWEIGHT_KG) * (minutes / 60);
}

/** Un cours, du cardio : toute la durée compte. */
export const moderateKcal = (minutes: number, bodyWeightKg: BodyWeight): number =>
  burned(MODERATE_MET, minutes, bodyWeightKg);

/** Une séance de musculation : sa durée, dans la limite de ce que ses séries occupent. 0 : on ne sait pas. */
export const strengthKcal = (minutes: number, sets: number, bodyWeightKg: BodyWeight): number =>
  minutes < sets * MIN_MINUTES_PER_SET
    ? 0
    : burned(STRENGTH_NET_MET, Math.min(minutes, sets * MAX_MINUTES_PER_SET), bodyWeightKg);

/** Formate une estimation calorique affichée à l'utilisateur ("≈145 kcal") —
 *  jamais de fausse précision sur une valeur qui reste une estimation. */
export function formatEstimatedKcal(kcal: number): string {
  return `≈${Math.round(kcal)}`;
}
