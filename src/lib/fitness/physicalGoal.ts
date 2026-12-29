// Pure domain logic pour l'OBJECTIF PHYSIQUE — Phase 8. No React, no
// Supabase, no UI tokens.
//
// Doctrine (brief Phase 8, section OBJECTIF PRODUIT) : Phase 8 ORCHESTRE
// les moteurs existants (calorieStrategy.ts, macroStrategy.ts,
// adaptiveTdee.ts, bodyComposition.ts) — elle ne recrée ni un moteur TDEE,
// ni un moteur calorique, ni un moteur macros. `goal`/`target_rate`
// reprennent EXACTEMENT la taxonomie stable Phase 4 (`CalorieStrategyGoal`,
// `TargetRate`) — aucune deuxième taxonomie.
//
// Ce fichier couvre : validation d'un objectif (poids/BF cible facultatifs,
// détection de contradiction manifeste).

import {
  isCalorieStrategyGoal,
  rateDefinition,
  type CalorieStrategyGoal,
  type TargetRate,
} from "./calorieStrategy";
import { isValidBodyFatPercent } from "./bodyComposition";

/** Bornes plausibles pour un poids corporel — mêmes bornes que `body_tracking.weight` (une seule définition dans le projet). */
const PHYSICAL_GOAL_WEIGHT_RANGE = { MIN: 20, MAX: 500 } as const;

export interface PhysicalGoalInput {
  goal: CalorieStrategyGoal;
  targetRate: TargetRate | null;
  targets: { targetWeightKg: number | null; targetBodyFatPercent: number | null };
  starting: { startingWeightKg: number | null; startingBodyFatPercent: number | null };
}

type PhysicalGoalValidationResult = { status: "valid" } | { status: "invalid"; reasons: string[] };

function isValidWeight(value: number | null): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= PHYSICAL_GOAL_WEIGHT_RANGE.MIN &&
    value <= PHYSICAL_GOAL_WEIGHT_RANGE.MAX
  );
}

/**
 * Valide un objectif physique AVANT toute persistance (§7 du brief).
 * Refuse proprement les données invalides et les contradictions
 * manifestes (ex. `fat_loss` avec un poids cible nettement supérieur au
 * poids de départ) — jamais silencieusement acceptées. Poids/BF cible
 * restent TOUJOURS facultatifs (§3/§4/§6) : `null` des deux côtés est
 * `"valid"`.
 */
export function validatePhysicalGoalInput(input: PhysicalGoalInput): PhysicalGoalValidationResult {
  if (!isCalorieStrategyGoal(input.goal)) {
    return { status: "invalid", reasons: ["Objectif inconnu."] };
  }
  const reasons: string[] = [];

  // §9 : le rythme doit exister pour l'objectif choisi, et le maintien n'en a pas.
  if (input.targetRate != null && !rateDefinition(input.goal, input.targetRate)) {
    reasons.push(
      {
        fat_loss: "Rythme invalide pour une perte de gras.",
        maintenance: "Le maintien ne prend pas de rythme.",
        muscle_gain: "Rythme invalide pour une prise de muscle.",
      }[input.goal],
    );
  }

  const { targetWeightKg, targetBodyFatPercent } = input.targets;
  const { startingWeightKg, startingBodyFatPercent } = input.starting;

  if (targetWeightKg != null) {
    if (!isValidWeight(targetWeightKg)) {
      reasons.push(
        `Indique un poids entre ${PHYSICAL_GOAL_WEIGHT_RANGE.MIN} et ${PHYSICAL_GOAL_WEIGHT_RANGE.MAX} kg.`,
      );
    } else if (startingWeightKg != null && isValidWeight(startingWeightKg)) {
      if (input.goal === "fat_loss" && targetWeightKg >= startingWeightKg) {
        reasons.push("Pour perdre du gras, vise un poids plus bas que le tien.");
      }
      if (input.goal === "muscle_gain" && targetWeightKg <= startingWeightKg) {
        reasons.push("Pour prendre du muscle, vise un poids plus haut que le tien.");
      }
    }
  }

  if (targetBodyFatPercent != null) {
    if (!isValidBodyFatPercent(targetBodyFatPercent)) {
      reasons.push("Indique un taux de gras plausible, entre 1 et 70 %.");
    } else if (
      startingBodyFatPercent != null &&
      isValidBodyFatPercent(startingBodyFatPercent) &&
      input.goal === "fat_loss" &&
      targetBodyFatPercent >= startingBodyFatPercent
    ) {
      reasons.push("Pour perdre du gras, vise un taux plus bas que le tien.");
    }
  }

  return reasons.length > 0 ? { status: "invalid", reasons } : { status: "valid" };
}
