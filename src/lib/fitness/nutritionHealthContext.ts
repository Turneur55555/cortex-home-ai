// Pure domain logic — contexte DÉTERMINISTE pour l'analyse intelligente
// Santé nutritionnelle (Phase 9A). No React, no Supabase, no network.
//
// Principe architectural absolu (brief Phase 9) :
//   Moteurs déterministes → structured facts → analyse/explication → utilisateur
// Ce fichier ne fait QUE l'étape "structured facts" : il assemble des
// valeurs DÉJÀ calculées par les moteurs existants (jamais recalculées
// ici) en un objet minimal, typé, et volontairement dépourvu de toute
// donnée personnelle (nom/email/id Supabase/chemins Storage/photos —
// aucun de ces champs n'existe dans ce type par construction, §22 du
// brief). L'IA ne reçoit jamais un dump de lignes Supabase brutes (§8).

import type { AdaptiveTdeeCalibrationState } from "./adaptiveTdeeCalibration";
import type { AdaptiveTdeeConfidence, AdaptiveTdeeStatus } from "./adaptiveTdee";
import type { CalorieStrategyGoal, FatLossRate, MuscleGainRate } from "./calorieStrategy";
import type { ProteinBasis } from "./macroStrategy";
import type { BodyFatMethod, ConfidenceLevel } from "./bodyComposition";
import type { GoalProgressState } from "./goalProgress";

/** Fiabilité d'une mesure, pour que l'IA ne prenne pas une estimation pour un fait (§7/§62 du brief). */
type DataQuality = "low_confidence" | "medium_confidence" | "high_confidence";

interface MetabolismFacts {
  bmrKcal: number | null;
  neatKcal: number | null;
  eatKcal: number | null;
  tefKcal: number | null;
  tdeeModeledKcal: number | null;
  tdeeObservedKcal: number | null;
  tdeeObservedStatus: AdaptiveTdeeStatus;
  tdeeObservedConfidence: AdaptiveTdeeConfidence | null;
  tdeeAdaptiveKcal: number | null;
  calibrationState: AdaptiveTdeeCalibrationState;
  divergenceSuspected: boolean;
}

interface NutritionFacts {
  caloriesConsumedTodayKcal: number | null;
  calorieGoalKcal: number | null;
  calorieRecommendationKcal: number | null;
  calorieMode: "manual" | "automatic";
  proteinsCurrentG: number | null;
  carbsCurrentG: number | null;
  fatsCurrentG: number | null;
  proteinsRecommendedG: number | null;
  carbsRecommendedG: number | null;
  fatsRecommendedG: number | null;
  proteinBasis: ProteinBasis | null;
  macroMode: "manual" | "automatic";
  proteinLocked: boolean;
  carbsLocked: boolean;
  fatLocked: boolean;
}

interface BodyCompositionFacts {
  weightKg: number | null;
  weightSmoothedKg: number | null;
  bodyFatPercent: number | null;
  bodyFatMinPercent: number | null;
  bodyFatMaxPercent: number | null;
  bodyFatMethod: BodyFatMethod | null;
  bodyFatConfidence: ConfidenceLevel | null;
  leanMassKg: number | null;
  fatMassKg: number | null;
  measurementAgeDays: number | null;
  dataQuality: DataQuality;
}

interface PhysicalGoalFacts {
  goal: CalorieStrategyGoal;
  targetRate: FatLossRate | MuscleGainRate | null;
  startingWeightKg: number | null;
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  startingBodyFatPercent: number | null;
  currentBodyFatPercent: number | null;
  targetBodyFatPercent: number | null;
  estimatedDurationWeeks: number | null;
}

interface NutritionHealthFacts {
  metabolism: MetabolismFacts;
  nutrition: NutritionFacts;
  bodyComposition: BodyCompositionFacts | null;
  physicalGoal: PhysicalGoalFacts | null;
  progress: { state: GoalProgressState } | null;
}

export interface NutritionHealthAnalysisContext extends NutritionHealthFacts {
  automation: Pick<NutritionFacts, "calorieMode" | "macroMode">;
  /** Étiquettes courtes signalant explicitement ce qui manque/est incertain — jamais deviné par l'IA (§7). */
  dataQuality: { flags: string[] };
}

/** Ajoute aux valeurs des moteurs les étiquettes de ce qui manque ou reste incertain. */
export function buildNutritionHealthAnalysisContext(
  facts: NutritionHealthFacts,
): NutritionHealthAnalysisContext {
  const { metabolism, nutrition, bodyComposition, physicalGoal, progress } = facts;
  const checks: Array<[boolean, string]> = [
    [metabolism.bmrKcal == null, "bmr_missing"],
    [metabolism.tdeeObservedStatus === "insufficient_data", "tdee_observed_insufficient_data"],
    [metabolism.calibrationState === "model_only", "tdee_adaptive_not_calibrated"],
    [metabolism.divergenceSuspected, "tdee_divergence_suspected"],
    [nutrition.calorieGoalKcal == null, "calorie_goal_missing"],
    [bodyComposition == null, "body_composition_missing"],
    [bodyComposition?.dataQuality === "low_confidence", "body_composition_low_confidence"],
    [physicalGoal == null, "physical_goal_missing"],
    [progress?.state === "insufficient_data", "progress_insufficient_data"],
  ];
  return {
    ...facts,
    automation: { calorieMode: nutrition.calorieMode, macroMode: nutrition.macroMode },
    dataQuality: { flags: checks.filter(([applies]) => applies).map(([, flag]) => flag) },
  };
}

// ---------------------------------------------------------------------
// Contrat de sortie — jamais du Markdown libre incontrôlé (§9 du brief)
// ---------------------------------------------------------------------

type NutritionHealthAnalysisStatus = "good" | "attention" | "insufficient_data";
type NutritionHealthInsightSeverity = "info" | "attention";

interface NutritionHealthInsight {
  title: string;
  explanation: string;
  severity: NutritionHealthInsightSeverity;
}

export interface NutritionHealthAnalysisResult {
  headline: string;
  summary: string;
  status: NutritionHealthAnalysisStatus;
  insights: NutritionHealthInsight[];
  nextSteps: string[];
}

const MAX_INSIGHTS = 6;
const MAX_NEXT_STEPS = 4;
const MAX_TEXT_LENGTH = 600;

function isNonEmptyShortString(value: unknown, maxLength = MAX_TEXT_LENGTH): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

/**
 * Validation défensive de la réponse du provider (§9/§18 : jamais du texte
 * libre non vérifié affiché tel quel). Retourne `null` si la forme ne
 * correspond pas exactement au contrat — l'appelant doit alors traiter
 * cela comme un échec (fallback sans IA, §19), jamais afficher une
 * structure partielle devinée.
 */
export function parseNutritionHealthAnalysisResult(
  raw: unknown,
): NutritionHealthAnalysisResult | null {
  if (raw == null || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;

  if (!isNonEmptyShortString(r.headline, 120)) return null;
  if (!isNonEmptyShortString(r.summary)) return null;
  if (r.status !== "good" && r.status !== "attention" && r.status !== "insufficient_data")
    return null;
  if (!Array.isArray(r.insights) || r.insights.length > MAX_INSIGHTS) return null;
  if (!Array.isArray(r.nextSteps) || r.nextSteps.length > MAX_NEXT_STEPS) return null;

  const insights: NutritionHealthInsight[] = [];
  for (const raw_ of r.insights) {
    if (raw_ == null || typeof raw_ !== "object") return null;
    const i = raw_ as Record<string, unknown>;
    if (!isNonEmptyShortString(i.type, 60)) return null;
    if (!isNonEmptyShortString(i.title, 120)) return null;
    if (!isNonEmptyShortString(i.explanation)) return null;
    if (i.severity !== "info" && i.severity !== "attention") return null;
    insights.push({
      title: i.title,
      explanation: i.explanation,
      severity: i.severity,
    });
  }

  const nextSteps: string[] = [];
  for (const step of r.nextSteps) {
    if (!isNonEmptyShortString(step, 200)) return null;
    nextSteps.push(step);
  }

  return { headline: r.headline, summary: r.summary, status: r.status, insights, nextSteps };
}
