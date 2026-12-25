// Pure domain logic for la recommandation de MACRONUTRIMENTS — Phase 5A
// (recommandation) + Phase 5B (verrous individuels) de la refonte Santé
// nutritionnelle. No React, no Supabase, no UI tokens.
//
// Répond à : « Comment répartir intelligemment les calories entre
// protéines, lipides et glucides ? ». Produit une RECOMMANDATION
// déterministe et explicable — cette fonction ne MODIFIE JAMAIS elle-même
// `nutrition_goals.proteins/carbs/fats` (l'écriture réelle passe par
// `useApplyMacroGoal`/la RPC `apply_macro_goal_adjustment`, voir
// `useNutritionGoals.ts`).
//
// Travaille sur l'enveloppe calorique ACTIVE (`nutrition_goals.calories`),
// jamais sur une recommandation Cortex qui n'a pas encore été appliquée
// (voir lib/fitness/calorieStrategy.ts) — mais `computeMacroStrategy` est
// une fonction pure de `calories` : l'appeler avec une autre valeur que
// l'objectif actif EST la fonction de simulation demandée pour une future
// enveloppe (aucune fonction séparée nécessaire).
//
// Verrous (Phase 5B) : un verrou ne stocke PAS de valeur dédiée — la valeur
// verrouillée EST la valeur active correspondante dans `nutrition_goals`
// (voir migration 20260808090000). Le pipeline protéines → lipides → glucides
// remplace chaque étape verrouillée par la valeur imposée.

import { calculateCaloriesFromMacros } from "@/lib/nutrition/macros";
import type { CalorieStrategyGoal } from "./calorieStrategy";

// ---------------------------------------------------------------------
// Constantes centralisées
// ---------------------------------------------------------------------

export const MACRO_STRATEGY_COEFFICIENTS = {
  /**
   * g de protéines / kg de poids corporel / jour, par objectif. Basé sur le
   * poids TOTAL, jamais un pourcentage des calories (voir §14 du brief : un
   * changement de calories seul ne doit pas faire varier les protéines).
   * `fat_loss` le plus élevé (protection de la masse maigre en déficit),
   * `muscle_gain` élevé mais pas supérieur (le surplus calorique soutient
   * déjà l'anabolisme), `maintenance` intermédiaire. Plages courantes de la
   * littérature sur la nutrition sportive — volontairement simples, pas une
   * fausse précision (2.2, pas "2.17").
   */
  PROTEIN_G_PER_KG: {
    fat_loss: 2.2,
    maintenance: 1.8,
    muscle_gain: 2.0,
  } satisfies Record<CalorieStrategyGoal, number>,
  /**
   * Plancher lipides — le plus élevé des deux calculs suivants est retenu
   * (protection à la fois en absolu et relativement à l'enveloppe
   * calorique) :
   *  - `FAT_G_PER_KG_MIN` × poids ;
   *  - `FAT_MIN_PERCENT_OF_CALORIES` × calories, converti en grammes.
   * Sert de CIBLE dans le pipeline (pas juste un plancher qu'on dépasserait
   * ensuite) — les glucides absorbent tout le reste, voir §7 du brief.
   */
  FAT_G_PER_KG_MIN: 0.8,
  FAT_MIN_PERCENT_OF_CALORIES: 0.2,
  /**
   * Garde-fou §5 du brief Phase 5 : la composition corporelle (`body_
   * tracking.body_fat`) reste optionnelle, et le moteur retombe TOUJOURS
   * sur le poids corporel total par défaut — jamais de blocage/formulaire
   * obligatoire. À la place, le poids utilisé pour les calculs g/kg
   * (protéines ET lipides) est plafonné : au-delà, un poids corporel très
   * élevé ne fait plus grimper la recommandation en grammes de façon non
   * bornée. Depuis la Phase 7, un appelant qui dispose d'une composition
   * corporelle suffisamment récente et fiable peut fournir
   * `MacroStrategyInput.proteinTargetOverrideG` (calculé depuis la masse
   * maigre, voir `bodyCompositionForNutrition.ts`) pour remplacer
   * uniquement l'étape protéines de ce pipeline — le plafond ci-dessous
   * continue de s'appliquer à la masse maigre dans ce cas (voir
   * `computeLeanMassProteinTargetG`), jamais retiré.
   */
  BODYWEIGHT_CAP_KG: 120,
  /** Arrondi humain des macros affichées — évite "163.7 g". */
  ROUNDING_STEP_G: 5,
  /**
   * Tolérance énergétique entre `macroCalories` (P×4+C×4+L×9 après arrondi)
   * et l'objectif calorique — au-delà, un seul ajustement des glucides
   * (variable la plus flexible) rapproche le total, sans boucle.
   */
  CALORIE_TOLERANCE_KCAL: 50,
  /**
   * Garde-fou Phase 7 (§24/§41 du brief) : même quand une nouvelle
   * composition corporelle rend un réalignement AUTOMATIQUE des protéines
   * éligible, un seul ajustement automatique ne peut jamais s'écarter de
   * plus de cette valeur (en grammes) par rapport à la valeur ACTIVE —
   * règle produit conservatrice et volontairement ronde, pas une
   * certitude physiologique. Voir `clampAutomaticProteinTarget`. Ne
   * s'applique jamais à une application MANUELLE (clic explicite de
   * l'utilisateur = pas de saut « caché »).
   */
  MAX_AUTO_PROTEIN_ADJUSTMENT_STEP_G: 30,
} as const;

// ---------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------

/** D'où vient la cible protéique retenue par `computeMacroStrategy` — exposé pour l'UI (§14/§27 du brief Phase 7), jamais utilisé pour changer le comportement du pipeline lui-même. */
export type ProteinBasis = "body_weight" | "lean_mass";

export interface MacroStrategyInput {
  /** Enveloppe calorique à répartir — généralement `nutrition_goals.calories`, mais toute valeur permet de simuler une autre enveloppe. */
  calories: number | null;
  bodyWeightKg: number | null;
  goal: CalorieStrategyGoal;
  /**
   * Verrous Phase 5B — `undefined`/`null` = macro non verrouillée. Une
   * valeur (y compris `0`) fige la macro correspondante à ce nombre de
   * grammes exact, quel que soit le reste du calcul (§10 du brief Phase
   * 5B : « Un verrou utilisateur est prioritaire sur Cortex »). Le
   * transmetteur (hook/UI) doit y passer la valeur ACTIVE de
   * `nutrition_goals` au moment où le verrou est activé — cette fonction
   * ne connaît que la valeur reçue, jamais une origine.
   */
  lockedProteinsG?: number | null;
  lockedCarbsG?: number | null;
  lockedFatsG?: number | null;
  /**
   * Phase 7 (§7/§11 du brief) : cible protéique déjà calculée depuis la
   * masse maigre (voir `computeLeanMassProteinTargetG` dans
   * `bodyCompositionForNutrition.ts`), en grammes, à utiliser À LA PLACE
   * de `poids × PROTEIN_G_PER_KG[goal]` pour cette seule étape du
   * pipeline — tout le reste (lipides, glucides, arrondi, enveloppe,
   * verrous) reste strictement identique. `undefined`/`null`/négatif/non
   * fini = ignoré, comportement Phase 5 inchangé (repli poids corporel).
   * Un verrou protéines actif reste TOUJOURS prioritaire sur cette valeur
   * (le verrou n'appelle même pas ce chemin, voir `computeMacroStrategyLocked`).
   */
  proteinTargetOverrideG?: number | null;
}

export interface MacroStrategyResult {
  calorieTarget: number | null;
  /** `null` uniquement si non calculable — voir `limitReasons`. */
  proteinsG: number | null;
  fatsG: number | null;
  carbsG: number | null;
  /** `"lean_mass"` uniquement si `proteinTargetOverrideG` a été fourni ET utilisé (protéines non verrouillées) — `"body_weight"` sinon, y compris quand les protéines sont verrouillées. */
  proteinBasis: ProteinBasis;
  /** `true` si l'enveloppe a contraint une ou plusieurs cibles, ou si la donnée est insuffisante. */
  limited: boolean;
  limitReasons: string[];
  /** `true` si les TROIS macros sont verrouillées — Cortex ne peut plus rien calculer, voir §13 du brief Phase 5B. */
  allMacrosLocked: boolean;
  /** `true` si la somme des macros verrouillées dépasse déjà `calorieTarget` — application automatique bloquée, jamais de réduction silencieuse d'un verrou (§15 du brief Phase 5B). */
  locksIncompatible: boolean;
}

// ---------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------

function isValidPositiveFinite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** Comme `isValidPositiveFinite`, mais `0` est accepté (une cible protéique dérivée d'une masse maigre nulle n'a pas de sens en pratique, mais ce n'est pas cette fonction qui doit le décider — elle ne fait que valider la forme). */
function isValidNonNegativeFinite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isKnownGoal(value: string): value is CalorieStrategyGoal {
  return value === "fat_loss" || value === "maintenance" || value === "muscle_gain";
}

function roundToStep(value: number, step: number): number {
  return Math.max(0, Math.round(value / step) * step);
}

function unavailable(calorieTarget: number | null, reason: string): MacroStrategyResult {
  return {
    calorieTarget,
    proteinsG: null,
    fatsG: null,
    carbsG: null,
    proteinBasis: "body_weight",
    limited: true,
    limitReasons: [reason],
    allMacrosLocked: false,
    locksIncompatible: false,
  };
}

/** `undefined`/`null`/négatif/non-fini → pas de verrou. `0` est une valeur de verrou valide. */
function normalizeLock(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

// ---------------------------------------------------------------------
// Moteur principal
// ---------------------------------------------------------------------

/**
 * Répartition macros déterministe : (1) protéines depuis le poids corporel (ou la masse maigre) et
 * l'objectif, (2) lipides à leur cible/plancher, (3) glucides = calories restantes. Une macro
 * verrouillée garde sa valeur exacte, ses calories sont réservées d'avance. Ne fabrique jamais de
 * valeur si `calories`/`bodyWeightKg` sont indisponibles ou si `goal` est inconnu.
 */
export function computeMacroStrategy(input: MacroStrategyInput): MacroStrategyResult {
  const { calories: calorieTarget, bodyWeightKg, goal } = input;
  if (!isValidPositiveFinite(calorieTarget)) {
    return unavailable(null, "Objectif calorique indisponible — recommandation impossible.");
  }
  if (!isValidPositiveFinite(bodyWeightKg)) {
    return unavailable(
      calorieTarget,
      "Poids corporel indisponible — nécessaire pour une recommandation de protéines fiable.",
    );
  }
  if (!isKnownGoal(goal)) return unavailable(calorieTarget, "Objectif inconnu.");

  const {
    PROTEIN_G_PER_KG,
    FAT_G_PER_KG_MIN,
    FAT_MIN_PERCENT_OF_CALORIES,
    BODYWEIGHT_CAP_KG,
    ROUNDING_STEP_G,
    CALORIE_TOLERANCE_KCAL,
  } = MACRO_STRATEGY_COEFFICIENTS;
  const lockedProteinG = normalizeLock(input.lockedProteinsG);
  const lockedCarbsG = normalizeLock(input.lockedCarbsG);
  const lockedFatG = normalizeLock(input.lockedFatsG);
  const hasLocks = lockedProteinG != null || lockedCarbsG != null || lockedFatG != null;
  const lockedCalories =
    (lockedProteinG ?? 0) * 4 + (lockedCarbsG ?? 0) * 4 + (lockedFatG ?? 0) * 9;

  // Les trois macros sont verrouillées : Cortex ne fait que constater.
  if (lockedProteinG != null && lockedCarbsG != null && lockedFatG != null) {
    const total = calculateCaloriesFromMacros(lockedProteinG, lockedCarbsG, lockedFatG);
    const outOfTolerance = Math.abs(total - calorieTarget) > CALORIE_TOLERANCE_KCAL;
    return {
      calorieTarget,
      proteinsG: lockedProteinG,
      carbsG: lockedCarbsG,
      fatsG: lockedFatG,
      proteinBasis: "body_weight",
      limited: outOfTolerance,
      limitReasons: outOfTolerance
        ? [
            "Toutes les macros sont verrouillées : impossible de les ajuster pour respecter l'objectif calorique sans casser un verrou.",
          ]
        : [],
      allMacrosLocked: true,
      locksIncompatible: false,
    };
  }

  // Les verrous dépassent déjà l'enveloppe : jamais de réduction silencieuse d'un verrou.
  if (lockedCalories > calorieTarget) {
    return {
      calorieTarget,
      proteinsG: lockedProteinG ?? 0,
      carbsG: lockedCarbsG ?? 0,
      fatsG: lockedFatG ?? 0,
      proteinBasis: "body_weight",
      limited: true,
      limitReasons: [
        "Les valeurs verrouillées dépassent déjà l'objectif calorique actif — application automatique bloquée.",
      ],
      allMacrosLocked: false,
      locksIncompatible: true,
    };
  }

  const limitReasons: string[] = [];
  const cappedWeightKg = Math.min(bodyWeightKg, BODYWEIGHT_CAP_KG);
  if (bodyWeightKg > BODYWEIGHT_CAP_KG) {
    limitReasons.push(
      `Calcul des protéines/lipides basé sur un poids plafonné à ${BODYWEIGHT_CAP_KG} kg pour rester raisonnable.`,
    );
  }

  let remaining = calorieTarget - lockedCalories;

  // Protéines — une cible issue de la masse maigre remplace poids × coefficient, sauf verrou.
  const leanMassTargetG = isValidNonNegativeFinite(input.proteinTargetOverrideG)
    ? input.proteinTargetOverrideG
    : null;
  let proteinG = lockedProteinG;
  let proteinTakesAll = false;
  if (proteinG == null) {
    proteinG = leanMassTargetG ?? cappedWeightKg * PROTEIN_G_PER_KG[goal];
    if (proteinG * 4 >= remaining) {
      proteinTakesAll = true;
      proteinG = remaining / 4;
      limitReasons.push(
        `Enveloppe calorique ${hasLocks ? "restante " : ""}insuffisante même pour les protéines seules — cas extrême.`,
      );
    }
    remaining = Math.max(0, remaining - proteinG * 4);
  }

  // Lipides — plancher basé sur l'objectif calorique TOTAL, pas sur le budget restant.
  let fatG = lockedFatG;
  if (fatG == null) {
    fatG = Math.max(
      cappedWeightKg * FAT_G_PER_KG_MIN,
      (calorieTarget * FAT_MIN_PERCENT_OF_CALORIES) / 9,
    );
    if (fatG * 9 > remaining) {
      fatG = remaining / 9;
      if (!proteinTakesAll) {
        limitReasons.push(
          "Lipides réduits sous leur cible pour respecter l'enveloppe calorique après les protéines.",
        );
      }
    }
    remaining = Math.max(0, remaining - fatG * 9);
  }

  // Glucides — variable d'ajustement, jamais négative.
  proteinG = roundToStep(proteinG, ROUNDING_STEP_G);
  fatG = roundToStep(fatG, ROUNDING_STEP_G);
  let carbsG = roundToStep(lockedCarbsG ?? remaining / 4, ROUNDING_STEP_G);

  // Tolérance : un seul ajustement des glucides, s'ils ne sont pas verrouillés.
  const calorieDifference = calculateCaloriesFromMacros(proteinG, carbsG, fatG) - calorieTarget;
  if (Math.abs(calorieDifference) > CALORIE_TOLERANCE_KCAL) {
    if (lockedCarbsG != null) {
      limitReasons.push(
        "Les glucides sont verrouillés : l'apport total ne peut pas être rapproché davantage de l'objectif calorique sans casser un verrou.",
      );
    } else {
      const stepsToRemove = Math.round(calorieDifference / 4 / ROUNDING_STEP_G);
      const nudgedCarbsG = Math.max(0, carbsG - stepsToRemove * ROUNDING_STEP_G);
      if (nudgedCarbsG !== carbsG) {
        carbsG = nudgedCarbsG;
        limitReasons.push(
          "Glucides ajustés pour rapprocher l'apport total de l'objectif calorique.",
        );
      }
    }
  }

  return {
    calorieTarget,
    proteinsG: proteinG,
    fatsG: fatG,
    carbsG,
    proteinBasis: lockedProteinG == null && leanMassTargetG != null ? "lean_mass" : "body_weight",
    limited: limitReasons.length > 0,
    limitReasons,
    allMacrosLocked: false,
    locksIncompatible: false,
  };
}

// ---------------------------------------------------------------------
// Comparaison avec les macros actives — jamais utilisée pour écrire
// automatiquement `nutrition_goals.proteins/carbs/fats`.
// ---------------------------------------------------------------------

interface MacroComparisonEntry {
  current: number | null;
  recommended: number | null;
  /** `recommended - current`, en grammes. `null` si l'un des deux manque. */
  differenceG: number | null;
}

interface MacroComparison {
  proteins: MacroComparisonEntry;
  carbs: MacroComparisonEntry;
  fats: MacroComparisonEntry;
}

interface CurrentMacros {
  proteins: number | null;
  carbs: number | null;
  fats: number | null;
}

export function compareMacros(
  current: CurrentMacros,
  recommended: MacroStrategyResult,
): MacroComparison {
  const entry = (c: number | null, r: number | null): MacroComparisonEntry => ({
    current: c,
    recommended: r,
    differenceG: c != null && r != null ? Math.round((r - c) * 10) / 10 : null,
  });
  return {
    proteins: entry(current.proteins, recommended.proteinsG),
    carbs: entry(current.carbs, recommended.carbsG),
    fats: entry(current.fats, recommended.fatsG),
  };
}

// ---------------------------------------------------------------------
// Mode AUTOMATIQUE macros (Phase 5B) — éligibilité d'un réalignement,
// jamais l'application elle-même (voir `useApplyMacroGoal`). `macro_
// strategy_mode` est une préférence INDÉPENDANTE de `calorie_strategy_
// mode` (voir migration 20260808090000) : ce mode peut être automatique
// même si les calories restent manuelles, et inversement.
//
// PAS de cooldown ici, volontairement (§26 du brief) : le cooldown
// calorique (7 jours, `AUTO_CALORIE_ADJUSTMENT_CONFIG`) protège une
// DÉCISION (combien manger). Les macros ne sont qu'une CONSÉQUENCE de
// cette décision déjà prise — si les calories changent aujourd'hui, les
// macros doivent pouvoir se réaligner aujourd'hui, pas dans une semaine.
// L'idempotence vient plutôt de la comparaison "déjà aligné" ci-dessous
// (§27 : aucune écriture pour un écart nul) + de la protection `useRef`
// côté appelant (même pattern que Phase 4B).
// ---------------------------------------------------------------------

/**
 * Garde-fou Phase 7 (§24/§41) : plafonne l'écart, en grammes, entre une
 * cible protéique brute (issue de la masse maigre) et la valeur de
 * protéines ACTIVE, pour un réalignement AUTOMATIQUE uniquement. À
 * appeler par le composant qui construit `proteinTargetOverrideG` avant
 * de le transmettre à `computeMacroStrategy`, uniquement quand le mode
 * est automatique — jamais pour une application manuelle (l'utilisateur
 * voit et choisit d'appliquer la pleine recommandation).
 */
export function clampAutomaticProteinTarget(
  rawTargetProteinG: number,
  currentProteinsG: number | null,
): number {
  if (currentProteinsG == null || !Number.isFinite(currentProteinsG)) {
    return rawTargetProteinG;
  }
  const { MAX_AUTO_PROTEIN_ADJUSTMENT_STEP_G } = MACRO_STRATEGY_COEFFICIENTS;
  const upperBound = currentProteinsG + MAX_AUTO_PROTEIN_ADJUSTMENT_STEP_G;
  const lowerBound = Math.max(0, currentProteinsG - MAX_AUTO_PROTEIN_ADJUSTMENT_STEP_G);
  return Math.min(upperBound, Math.max(lowerBound, rawTargetProteinG));
}

interface AutoMacroAdjustmentResult {
  eligible: boolean;
  /** Valeurs à appliquer si `eligible` (locked ou non — la RPC réécrit les trois pour rester atomique), sinon `null`. */
  proposedProteinsG: number | null;
  proposedCarbsG: number | null;
  proposedFatsG: number | null;
}

export interface AutoMacroAdjustmentInput {
  /** `nutrition_goals.macro_strategy_mode`. */
  mode: "manual" | "automatic";
  /** Résultat de `computeMacroStrategy` — DOIT déjà recevoir les verrous actifs (§10 : un verrou est prioritaire sur Cortex, y compris en automatique). */
  recommended: MacroStrategyResult;
  currentProteinsG: number | null;
  currentCarbsG: number | null;
  currentFatsG: number | null;
}

/**
 * Détermine si un réalignement AUTOMATIQUE de `nutrition_goals.proteins/carbs/fats` est autorisé
 * maintenant. Ne modifie rien — purement décisionnel (voir `useApplyMacroGoal` pour l'écriture).
 */
export function evaluateAutoMacroAdjustment(
  input: AutoMacroAdjustmentInput,
): AutoMacroAdjustmentResult {
  const { recommended } = input;
  // Comparaison au gramme près : ignore le bruit d'une saisie manuelle (160.0 vs 160).
  const aligned =
    Math.round(input.currentProteinsG ?? NaN) === recommended.proteinsG &&
    Math.round(input.currentCarbsG ?? NaN) === recommended.carbsG &&
    Math.round(input.currentFatsG ?? NaN) === recommended.fatsG;
  const eligible =
    input.mode === "automatic" &&
    recommended.proteinsG != null &&
    !recommended.allMacrosLocked &&
    // Les verrous dépassent déjà l'enveloppe : jamais d'application automatique.
    !recommended.locksIncompatible &&
    !aligned;
  return {
    eligible,
    proposedProteinsG: eligible ? recommended.proteinsG : null,
    proposedCarbsG: eligible ? recommended.carbsG : null,
    proposedFatsG: eligible ? recommended.fatsG : null,
  };
}
