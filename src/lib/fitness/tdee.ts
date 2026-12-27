// Pure domain logic for the TDEE (Total Daily Energy Expenditure) engine —
// Phase 2E de la refonte Santé nutritionnelle. Le TDEE est une DÉPENSE
// modélisée, jamais un objectif alimentaire : il agrège les quatre
// composantes déjà calculées séparément par Cortex (BMR, NEAT, EAT, TEF),
// sans en ajouter d'autres. No React, no Supabase, no UI tokens.
//
// TDEE = BMR + NEAT + EAT + TEF — rien d'autre. Pas d'objectif calorique,
// pas de déficit/surplus souhaité, pas de prédiction, pas d'adaptation
// métabolique (ce sera un futur "TDEE adaptatif", clairement distinct de ce
// TDEE modélisé).

interface TDEEComponents {
  /** kcal/j, ou `null` si le profil métabolique est incomplet. */
  bmr: number | null;
  /** kcal/j, ou `null` si aucune méthode NEAT n'est exploitable (voir neat.ts). */
  neat: number | null;
  /** kcal/j — TOUJOURS une valeur réelle (0 = aucune séance aujourd'hui, jamais "inconnu"). */
  eat: number;
  /** kcal/j — TOUJOURS une valeur réelle (0 = aucun macro consommé aujourd'hui, jamais "inconnu"). */
  tef: number;
}

type TDEEStatus = "complete" | "incomplete";

export interface DailyTDEE {
  /** Somme des 4 composantes, ou `null` si `status === "incomplete"`. */
  totalKcal: number | null;
  components: TDEEComponents;
  status: TDEEStatus;
}

/** Une dépense estimée se lit à 50 kcal près : plus de précision serait inventée. */
export const roundNeedsKcal = (kcal: number): number => Math.round(kcal / 50) * 50;

function safeNonNegative(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(0, value);
}

export interface TDEEInput {
  /** BMR du jour (computeBMR) — `null` si le profil métabolique est incomplet. */
  bmr: number | null | undefined;
  /** NEAT du jour (computeNEAT(...).kcal) — `null` si insuffisant. */
  neatKcal: number | null;
  /** EAT du jour (computeDailyEAT(...).kcal) — toujours un nombre, 0 valide. */
  eatKcal: number | null | undefined;
  /** TEF du jour (computeTEF(...).totalKcal) — toujours un nombre, 0 valide. */
  tefKcal: number | null | undefined;
}

/**
 * TDEE du jour = BMR + NEAT + EAT + TEF. Fonctionne pour n'importe quelle
 * date : cette fonction ne connaît pas de date, elle agrège des composantes
 * déjà calculées par l'appelant pour le jour demandé (mêmes conventions que
 * `computeTEF`/`computeDailyEAT`/`computeNEAT`).
 *
 * `status` distingue explicitement :
 *  - "complete"   : BMR ET NEAT sont tous deux disponibles (EAT/TEF sont
 *                   TOUJOURS disponibles — 0 est une vraie valeur, jamais
 *                   une donnée manquante) → `totalKcal` est un nombre ;
 *  - "incomplete" : BMR ou NEAT manque → `totalKcal` reste `null`. Ne JAMAIS
 *                   transformer silencieusement une composante inconnue en
 *                   0 dans le total — un total partiel serait trompeur
 *                   (ex. BMR=1650, EAT=300, TEF=200, NEAT=inconnu ne doit
 *                   jamais afficher "TDEE = 2150").
 */
export function computeDailyTDEE(input: TDEEInput): DailyTDEE {
  const bmr = safeNonNegative(input.bmr);
  const neat = safeNonNegative(input.neatKcal);
  const eat = safeNonNegative(input.eatKcal) ?? 0;
  const tef = safeNonNegative(input.tefKcal) ?? 0;

  const components: TDEEComponents = { bmr, neat, eat, tef };

  if (bmr == null || neat == null) {
    return { totalKcal: null, components, status: "incomplete" };
  }

  return {
    totalKcal: Math.round(bmr + neat + eat + tef),
    components,
    status: "complete",
  };
}
