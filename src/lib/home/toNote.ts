// « À noter » : ce qui manque et fausse toutes les moyennes — zéro React, zéro réseau.
//
// Deux trous seulement, les deux vrais (mesure du 25/12/2026) : le dîner de la veille (10 jours
// notés sur 25) et la pesée (dernière le 5 novembre). Rien d'autre n'a sa place ici :
// une liste de tâches de plus ne serait plus lue.

import { daysBetweenYMD } from "@/lib/fitness/todayCard";

/** Deux pesées par semaine : en dessous, `computeAdaptiveTdee` ne peut pas vérifier les calories. */
export const WEIGH_IN_EVERY_DAYS = 4;
/** Quelqu'un qui ne note plus ses repas depuis ce délai n'a pas à être relancé chaque matin. */
const LOGGING_ACTIVE_DAYS = 14;

export function dinnerToNote(input: {
  yesterday: string;
  /** Les repas notés hier ; `undefined` tant qu'ils ne sont pas lus (jamais « rien de noté »). */
  yesterdayMeals: ReadonlyArray<{ meal: string | null }> | undefined;
  closedDates: ReadonlySet<string>;
  /** Date du dernier repas noté avant hier compris, si on la connaît. */
  lastLoggedDate: string | null;
}): boolean {
  const { yesterday, yesterdayMeals, closedDates, lastLoggedDate } = input;
  if (!yesterdayMeals || closedDates.has(yesterday)) return false;
  if (yesterdayMeals.some((row) => row.meal === "diner")) return false;
  if (yesterdayMeals.length > 0) return true;
  return (
    lastLoggedDate !== null && daysBetweenYMD(lastLoggedDate, yesterday) <= LOGGING_ACTIVE_DAYS
  );
}

export interface WeighInToNote {
  lastWeightKg: number;
  daysSince: number;
}

/** La pesée attendue, ou `null`. Sans aucune pesée passée, on ne réclame rien. */
export function weighInToNote(
  lastWeighIn: { date: string; weightKg: number } | null,
  today: string,
): WeighInToNote | null {
  if (!lastWeighIn) return null;
  const daysSince = daysBetweenYMD(lastWeighIn.date, today);
  if (daysSince < WEIGH_IN_EVERY_DAYS) return null;
  return { lastWeightKg: lastWeighIn.weightKg, daysSince };
}
