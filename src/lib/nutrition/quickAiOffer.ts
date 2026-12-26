// Quand proposer « Photo » et « Dicter » directement sur un créneau vide —
// zéro React, zéro réseau.
//
// Mesure de production (01/12/2026) : du 1er au 8/11, 6 dîners sur 8 ont été
// saisis par l'IA (photo ou voix) et toutes ces journées étaient complètes ;
// à partir du 9/11, plus aucune IA le soir et 2 dîners seulement sur 20 jours.
// Le dîner change tous les soirs : aucune habitude ne le devine, la photo et
// la voix sont son vrai chemin. On les met donc à un appui, là où on regarde.

import type { MealSlug } from "./meals";

const DINNER: MealSlug = "diner";

/** À partir de cette heure, le dîner du jour se saisit plutôt en photo. */
const QUICK_AI_EVENING_HOUR = 18;

/**
 * Le créneau vide propose-t-il Photo / Dicter en un appui ?
 * - le dîner du jour, à partir de 18 h ;
 * - le dîner d'une journée passée resté vide (dîner du 3/11 photographié le
 *   4 au matin : on rattrape la veille).
 * Jamais un jour futur, jamais un autre repas (ils ont leurs habitudes).
 */
export function shouldOfferQuickAi(input: {
  meal: string;
  date: string;
  today: string;
  hour: number;
}): boolean {
  if (input.meal !== DINNER) return false;
  if (input.date > input.today) return false;
  if (input.date < input.today) return true;
  return input.hour >= QUICK_AI_EVENING_HOUR;
}
