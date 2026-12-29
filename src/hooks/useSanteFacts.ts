import { useEffect, useRef } from "react";
import { useBodyMeasurements, useWorkouts } from "@/hooks/use-fitness";
import {
  useActivityForDate,
  useLatestActivity,
  useRestingHrHistory,
} from "@/hooks/useDailyActivity";
import { useLatestBodyWeight } from "@/hooks/useLatestBodyWeight";
import { useMetabolicProfile } from "@/hooks/useMetabolicProfile";
import { useNutrition, useNutritionRange } from "@/hooks/useNutritionData";
import { useClosedNutritionDates } from "@/hooks/useNutritionDayClosures";
import {
  useApplyCalorieGoal,
  useApplyMacroGoal,
  useNutritionGoals,
} from "@/hooks/useNutritionGoals";
import { useNutritionTotals } from "@/hooks/useNutritionTotals";
import { usePhysicalGoal } from "@/hooks/usePhysicalGoal";
import { useUserPreferences } from "@/hooks/useUserPreferences";
import { addDaysYMD, localDateYMD } from "@/lib/dates";
import { computeWeeklyActivitySummary } from "@/lib/fitness/activitySummary";
import { ADAPTIVE_TDEE_THRESHOLDS, computeAdaptiveTdee } from "@/lib/fitness/adaptiveTdee";
import { computeAdaptiveTdeeCalibration } from "@/lib/fitness/adaptiveTdeeCalibration";
import { findLatestValue, findPreviousValue } from "@/lib/fitness/body";
import { computeFatMass } from "@/lib/fitness/bodyComposition";
import {
  computeLeanMassProteinTargetG,
  selectBodyCompositionForNutrition,
} from "@/lib/fitness/bodyCompositionForNutrition";
import {
  AUTO_CALORIE_ADJUSTMENT_CONFIG,
  computeCalorieStrategy,
  evaluateAutoCalorieAdjustment,
  type CalorieStrategyGoal,
  type TargetRate,
} from "@/lib/fitness/calorieStrategy";
import { averageDailyEAT, computeDailyEAT } from "@/lib/fitness/eat";
import { evaluateGoalProgress, isWeightGoalLikelyReached } from "@/lib/fitness/goalProgress";
import {
  computeBodyFatTargetProjection,
  computeGoalTrajectory,
} from "@/lib/fitness/goalTrajectory";
import {
  clampAutomaticProteinTarget,
  computeMacroStrategy,
  macrosAligned,
  macrosNeedRealignment,
  type MacroStrategyResult,
} from "@/lib/fitness/macroStrategy";
import { computeBMI, computeBMR } from "@/lib/fitness/metabolism";
import { computeNEAT, isNeatActivityLevel } from "@/lib/fitness/neat";
import { buildNutritionHealthAnalysisContext } from "@/lib/fitness/nutritionHealthContext";
import { evaluateSystemicRecovery } from "@/lib/fitness/systemicRecovery";
import { computeDailyTDEE } from "@/lib/fitness/tdee";
import { computeTEF } from "@/lib/fitness/tef";
import { completeDates } from "@/lib/nutrition/dayCompletion";

export type SanteFacts = ReturnType<typeof useSanteFacts>;

/**
 * Tout ce que montrent Corps et ses feuilles : données lues et résultats des moteurs,
 * calculés une seule fois. Applique aussi les ajustements automatiques que la personne a activés.
 */
export function useSanteFacts() {
  const today = localDateYMD();
  const { data: bodyRows, isLoading: bodyLoading } = useBodyMeasurements();
  const { data: latestWeight } = useLatestBodyWeight();
  const { prefs, isLoading: prefsLoading } = useUserPreferences();
  const heightCm = prefs.height_cm;
  const { data: profile, isLoading: profileLoading } = useMetabolicProfile();
  const { data: nutritionRows, isLoading: nutritionLoading } = useNutrition(today);
  const { data: rangeRows, isLoading: rangeLoading } = useNutritionRange(
    addDaysYMD(today, -(ADAPTIVE_TDEE_THRESHOLDS.ANALYSIS_WINDOW_DAYS - 1)),
    today,
  );
  const closedDates = useClosedNutritionDates();
  const { data: goalsData, isLoading: goalsLoading } = useNutritionGoals();
  const goals = goalsData ?? null;
  const { data: goalRow, isLoading: goalLoading } = usePhysicalGoal();
  const physicalGoal = goalRow ?? null;
  const { data: workoutRows, isLoading: workoutsLoading } = useWorkouts();
  const { data: latestActivity, isLoading: activityLoading } = useLatestActivity();
  const { data: todayActivity, isLoading: todayActivityLoading } = useActivityForDate(today);
  const { data: restingHrHistory } = useRestingHrHistory();
  const applyCalorieGoal = useApplyCalorieGoal();
  const applyMacroGoal = useApplyMacroGoal();
  const { totals, remaining } = useNutritionTotals(nutritionRows, goals);
  const workouts = workoutRows ?? undefined;

  // --- Corps ---
  const weight = findLatestValue(bodyRows, "weight") ?? latestWeight ?? null;
  const previousWeight = findPreviousValue(bodyRows, "weight");
  const composition = selectBodyCompositionForNutrition(
    (bodyRows ?? []).map((row) => ({
      date: row.date,
      bodyFatPercent: row.body_fat,
      bodyFatMinPercent: row.body_fat_min_percent,
      bodyFatMaxPercent: row.body_fat_max_percent,
      method: row.body_fat_method,
    })),
    today,
    weight,
  );

  // --- Dépense énergétique ---
  const sex = profile?.sex ?? null;
  const age = profile?.age ?? null;
  const profileIncomplete = !profileLoading && (sex == null || age == null);
  const bmr =
    sex != null && age != null && weight != null && heightCm != null
      ? computeBMR(sex, age, weight, heightCm)
      : null;
  // Le besoin d'une journée ENTIÈRE : sport moyen du mois, digestion de l'objectif du jour. Le
  // sport d'aujourd'hui et ce qui est déjà mangé à midi donnaient un conseil 200 kcal trop bas.
  const eat = { kcal: averageDailyEAT(workouts, weight, today) };
  const tef = computeTEF(goals?.proteins != null ? goals : totals);
  const neat = computeNEAT({
    bmr,
    activityLevel: profile?.activity_level,
    activeCalories: todayActivity?.activeCalories?.value ?? null,
    steps: todayActivity?.steps?.value ?? null,
    weightKg: weight,
    heightCm,
    // La montre compte la journée en cours : on en retire le sport du jour, pas la moyenne.
    eatKcal: computeDailyEAT(workouts, weight, today).kcal,
  });
  const tdee = computeDailyTDEE({
    bmr,
    neatKcal: neat.kcal,
    eatKcal: eat.kcal,
    tefKcal: tef.totalKcal,
  });
  // Seules les journées complètes (bouclées, ou dîner saisi) entrent dans le TDEE observé : un
  // dîner non noté n'est pas un déficit.
  const observedTdee = computeAdaptiveTdee({
    weightSamples: bodyRows ?? [],
    nutritionLogs: rangeRows ?? [],
    today,
    completeDates: completeDates(rangeRows ?? [], closedDates),
  });
  const calibration = computeAdaptiveTdeeCalibration({
    modeledTdeeKcal: tdee.totalKcal,
    observedTdeeKcal: observedTdee.observedTdeeKcal,
    observedStatus: observedTdee.status,
    observedConfidence: observedTdee.confidence,
  });

  // --- Stratégie calorique : préférences enregistrées dans `nutrition_goals` ---
  const calorieGoal = goals?.calories ?? null;
  const calorieMode = goals?.calorieStrategyMode ?? "manual";
  const strategyGoal: CalorieStrategyGoal = goals?.goal ?? "maintenance";
  const strategyRate: TargetRate = goals?.targetRate ?? "moderate";
  const calorieStrategy = computeCalorieStrategy({
    goal: strategyGoal,
    rate: strategyRate,
    weightKg: weight,
    calibration,
  });
  const autoCalories = evaluateAutoCalorieAdjustment({
    mode: calorieMode,
    currentCalories: calorieGoal,
    recommendedCalories: calorieStrategy.recommendedCalories,
    calibrationState: calibration.state,
    lastAutoAdjustmentAt: goals?.lastAutoAdjustmentAt ?? null,
    now: new Date().toISOString(),
  });

  // --- Répartition des macros de l'objectif calorique ACTIF ; un verrou fige la valeur active ---
  const macroMode = goals?.macroStrategyMode ?? "manual";
  const locks = {
    proteinLocked: goals?.proteinLocked ?? false,
    carbsLocked: goals?.carbsLocked ?? false,
    fatLocked: goals?.fatLocked ?? false,
  };
  const macros = {
    proteins: goals?.proteins ?? null,
    carbs: goals?.carbs ?? null,
    fats: goals?.fats ?? null,
  };
  const macrosFor = (calories: number | null, proteinTargetOverrideG: number | null) =>
    computeMacroStrategy({
      calories,
      bodyWeightKg: weight,
      goal: strategyGoal,
      lockedProteinsG: locks.proteinLocked ? macros.proteins : null,
      lockedCarbsG: locks.carbsLocked ? macros.carbs : null,
      lockedFatsG: locks.fatLocked ? macros.fats : null,
      proteinTargetOverrideG,
    });
  // La masse maigre affine la cible de protéines ; sans mensurations ni photos, repli sur le poids.
  const leanMassProteinG = composition
    ? computeLeanMassProteinTargetG(strategyGoal, composition.leanMassKg)
    : null;
  const macroStrategy = macrosFor(calorieGoal, leanMassProteinG);
  // En automatique : seulement si la composition est assez fiable, avec un saut plafonné, et aux
  // calories que l'ajustement automatique est sur le point d'appliquer.
  const autoMacros = macrosFor(
    autoCalories.eligible ? autoCalories.proposedCalories : calorieGoal,
    composition?.usableForAutomaticAdjustment && leanMassProteinG != null
      ? clampAutomaticProteinTarget(leanMassProteinG, macros.proteins)
      : null,
  );
  const autoMacrosEligible = macrosNeedRealignment(macroMode, autoMacros, macros);

  const macroInput = (strategy: MacroStrategyResult) => ({
    appliedProteins: strategy.proteinsG!,
    appliedCarbs: strategy.carbsG!,
    appliedFats: strategy.fatsG!,
    recommendedProteins: strategy.proteinsG,
    recommendedCarbs: strategy.carbsG,
    recommendedFats: strategy.fatsG,
    ...locks,
  });
  const macroReason = (strategy: MacroStrategyResult) =>
    strategy.proteinBasis === "lean_mass" ? "lean_mass" : undefined;
  const applyCalories = (
    mode: "manual_apply" | "automatic",
    appliedCalories: number,
    reason: string,
    withMacros?: MacroStrategyResult,
  ) =>
    applyCalorieGoal.mutate({
      mode,
      appliedCalories,
      recommendedCalories: calorieStrategy.recommendedCalories,
      goal: strategyGoal,
      targetRate: strategyGoal === "maintenance" ? null : strategyRate,
      referenceTdeeKcal: calorieStrategy.referenceTdeeKcal,
      referenceSource: calorieStrategy.referenceSource,
      reason,
      ...(withMacros && {
        macroMode: "automatic",
        ...macroInput(withMacros),
        macroReason: macroReason(withMacros),
      }),
    });
  const applyMacros = (mode: "manual_apply" | "automatic", strategy: MacroStrategyResult) =>
    applyMacroGoal.mutate({
      mode,
      ...macroInput(strategy),
      calorieTarget: calorieGoal,
      goal: strategyGoal,
      reason: macroReason(strategy),
    });

  // Ajustements automatiques, évalués à l'ouverture de la page (pas de tâche de fond dans une PWA).
  // Calories et macros ensemble passent par UNE seule RPC, jamais deux écritures qui pourraient se
  // désaligner. `applied` évite de réécrire tant que la relecture n'a pas fait retomber l'éligibilité.
  const applied = useRef({ calories: false, macros: false });
  useEffect(() => {
    if (autoCalories.eligible) {
      if (applied.current.calories || applyCalorieGoal.isPending) return;
      applied.current.calories = true;
      if (autoMacrosEligible) applied.current.macros = true;
      applyCalories(
        "automatic",
        autoCalories.proposedCalories!,
        `Ajustement automatique — pas maximal ${AUTO_CALORIE_ADJUSTMENT_CONFIG.MAX_AUTO_STEP_KCAL[calibration.state]} kcal (${calibration.state}).`,
        autoMacrosEligible ? autoMacros : undefined,
      );
    } else if (autoMacrosEligible && !applied.current.macros && !applyMacroGoal.isPending) {
      applied.current.macros = true;
      applyMacros("automatic", autoMacros);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCalories.eligible, autoCalories.proposedCalories, autoMacrosEligible]);

  // --- Objectif physique : le poids LISSÉ sert de poids actuel, à défaut le poids brut ---
  const { endTrendKg, weeklyTrendKg, measurementCount } = observedTdee.weight;
  const trendWeightKg = endTrendKg ?? weight;
  const trajectory =
    physicalGoal && computeGoalTrajectory({ ...physicalGoal, currentWeightKg: trendWeightKg });
  const zone = trajectory?.maintenanceZoneKg;
  const progress =
    physicalGoal &&
    evaluateGoalProgress({
      goal: physicalGoal.goal,
      weeklyTargetChangeKg: trajectory?.weeklyTargetChangeKg ?? null,
      maintenanceToleranceKg: zone ? (zone.maxKg - zone.minKg) / 2 : null,
      observedWeeklyTrendKg: weeklyTrendKg,
      measurementCount,
      windowCalendarDays: observedTdee.window.calendarDays,
    });

  /** Contexte de l'analyse IA : uniquement des valeurs déjà calculées ci-dessus, aucune donnée brute. */
  const analysisContext = () =>
    buildNutritionHealthAnalysisContext({
      metabolism: {
        bmrKcal: bmr,
        neatKcal: neat.kcal,
        eatKcal: eat.kcal,
        tefKcal: tef.totalKcal,
        tdeeModeledKcal: tdee.totalKcal,
        tdeeObservedKcal: observedTdee.observedTdeeKcal,
        tdeeObservedStatus: observedTdee.status,
        tdeeObservedConfidence: observedTdee.confidence,
        tdeeAdaptiveKcal: calibration.adaptiveTdeeKcal,
        calibrationState: calibration.state,
        divergenceSuspected: calibration.divergenceSuspected,
      },
      nutrition: {
        caloriesConsumedTodayKcal: totals.calories,
        calorieGoalKcal: calorieGoal,
        calorieRecommendationKcal: calorieStrategy.recommendedCalories,
        calorieMode,
        proteinsCurrentG: macros.proteins,
        carbsCurrentG: macros.carbs,
        fatsCurrentG: macros.fats,
        proteinsRecommendedG: macroStrategy.proteinsG,
        carbsRecommendedG: macroStrategy.carbsG,
        fatsRecommendedG: macroStrategy.fatsG,
        proteinBasis: macroStrategy.proteinBasis,
        macroMode,
        ...locks,
      },
      bodyComposition: composition && {
        weightKg: weight,
        weightSmoothedKg: endTrendKg,
        bodyFatPercent: composition.bodyFatPercent,
        bodyFatMinPercent: composition.bodyFatMinPercent,
        bodyFatMaxPercent: composition.bodyFatMaxPercent,
        bodyFatMethod: composition.method,
        bodyFatConfidence: composition.confidence,
        leanMassKg: composition.leanMassKg,
        fatMassKg: computeFatMass(weight, composition.bodyFatPercent),
        measurementAgeDays: Math.round(
          (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${composition.date}T00:00:00Z`)) /
            86_400_000,
        ),
        dataQuality: `${composition.confidence}_confidence`,
      },
      physicalGoal: physicalGoal && {
        goal: physicalGoal.goal,
        targetRate: physicalGoal.targetRate,
        startingWeightKg: physicalGoal.startingWeightKg,
        currentWeightKg: trendWeightKg,
        targetWeightKg: physicalGoal.targetWeightKg,
        startingBodyFatPercent: physicalGoal.startingBodyFatPercent,
        currentBodyFatPercent: composition?.bodyFatPercent ?? null,
        targetBodyFatPercent: physicalGoal.targetBodyFatPercent,
        estimatedDurationWeeks: trajectory?.estimatedDurationWeeks ?? null,
      },
      progress: progress && { state: progress },
    });

  return {
    loading: {
      goal: goalLoading,
      goals: goalsLoading,
      body: bodyLoading,
      profile: profileLoading || prefsLoading,
      nutrition: nutritionLoading,
      range: rangeLoading,
      workouts: workoutsLoading,
      activity: activityLoading,
      todayActivity: todayActivityLoading,
    },
    analysisContext,
    body: {
      measurementCount: bodyRows?.length ?? 0,
      weight,
      weightDelta:
        weight != null && previousWeight != null
          ? Math.round((weight - previousWeight) * 10) / 10
          : null,
      bmi: weight != null && heightCm != null ? computeBMI(weight, heightCm) : null,
      composition,
    },
    profile: {
      sex,
      age,
      heightCm,
      activityLevel: profile?.activity_level ?? null,
      incomplete: profileIncomplete,
      activityLevelMissing:
        !profileLoading && !profileIncomplete && !isNeatActivityLevel(profile?.activity_level),
    },
    energy: { bmr, neat, eat, tef, tdee, observedTdee, calibration },
    calories: {
      goal: calorieGoal,
      mode: calorieMode,
      strategyGoal,
      strategyRate,
      strategy: calorieStrategy,
      cooldown: autoCalories.reasons.includes("cooldown_active"),
      applying: applyCalorieGoal.isPending,
      apply: () =>
        applyCalories(
          "manual_apply",
          calorieStrategy.recommendedCalories!,
          "Application manuelle de la recommandation Cortex.",
        ),
    },
    macros: {
      current: macros,
      mode: macroMode,
      locks,
      strategy: macroStrategy,
      aligned: macrosAligned(macros, macroStrategy),
      applying: applyMacroGoal.isPending,
      apply: () => applyMacros("manual_apply", macroStrategy),
    },
    physicalGoal: physicalGoal && {
      ...physicalGoal,
      trajectory,
      progress: progress!,
      bodyFatProjection: computeBodyFatTargetProjection({
        currentWeightKg: trendWeightKg,
        currentBodyFatPercent: composition?.bodyFatPercent ?? null,
        targetBodyFatPercent: physicalGoal.targetBodyFatPercent,
      }),
      likelyReached: isWeightGoalLikelyReached({
        targetWeightKg: physicalGoal.targetWeightKg,
        smoothedCurrentWeightKg: endTrendKg,
        measurementCount,
      }),
    },
    trendWeightKg,
    nutrition: { totals, remaining, goals },
    activity: {
      latest: latestActivity ?? null,
      week: computeWeeklyActivitySummary(workouts, weight, 7),
      recovery: evaluateSystemicRecovery(restingHrHistory ?? []),
    },
  };
}
