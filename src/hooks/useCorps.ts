import { useMemo } from "react";
import { useBodyMeasurements } from "@/hooks/useBodyTracking";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useNutrition, useNutritionRange } from "@/hooks/useNutritionData";
import { useClosedNutritionDates } from "@/hooks/useNutritionDayClosures";
import { useSanteFacts } from "@/hooks/useSanteFacts";
import { addDaysYMD } from "@/lib/dates";
import {
  buildGoalDoubt,
  buildTapeBoard,
  buildYearStory,
  INTAKE_WINDOW_DAYS,
  intakeFromBalance,
  readIntake,
} from "@/lib/fitness/bodyBoard";
import { roundNeedsKcal } from "@/lib/fitness/tdee";
import { latestBodyFat, measureSeries, weighIns } from "@/lib/fitness/weightLog";
import { completeDates } from "@/lib/nutrition/dayCompletion";

export type Corps = ReturnType<typeof useCorps>;

/** Tout ce que montre la page Corps, calculé une fois. Les règles sont dans `lib/fitness/bodyBoard.ts`. */
export function useCorps() {
  const today = useLocalToday();
  const facts = useSanteFacts();
  const { data: rows } = useBodyMeasurements();
  const { data: pastMeals } = useNutritionRange(
    addDaysYMD(today, -INTAKE_WINDOW_DAYS),
    addDaysYMD(today, -1),
  );
  const { data: mealsToday } = useNutrition(today);
  const closedDates = useClosedNutritionDates();
  const { physicalGoal: goal, energy, calories, profile, loading } = facts;

  const measures = useMemo(() => {
    const known = rows ?? [];
    return {
      tape: buildTapeBoard(known),
      year: buildYearStory(known, today),
      weights: weighIns(known),
      bodyFat: measureSeries(known, "body_fat").at(-1) ?? null,
      muscle: measureSeries(known, "muscle_mass").at(-1) ?? null,
      fatMeasure: latestBodyFat(known, today),
      count: known.length,
    };
  }, [rows, today]);

  // Aujourd'hui vient de l'appareil : un repas noté à l'instant compte, même pas encore envoyé.
  const meals = useMemo(
    () => (pastMeals && mealsToday ? [...pastMeals, ...mealsToday] : null),
    [pastMeals, mealsToday],
  );
  const loggedDates = useMemo(
    () => meals && completeDates(meals, closedDates),
    [meals, closedDates],
  );
  const needs = energy.calibration.adaptiveTdeeKcal ?? energy.tdee.totalKcal;
  // Arrondi au même endroit que le chiffre affiché : les nombres se vérifient de tête.
  const needsKcal = needs === null ? null : roundNeedsKcal(needs);
  const intake = needsKcal === null ? null : intakeFromBalance(measures.weights, needsKcal, today);

  return {
    today,
    facts,
    rows: rows ?? [],
    /** Les mesures sont lues, y compris quand il n'y en a aucune. */
    measured: rows !== undefined,
    /** `null` tant que les repas ne se lisent pas : ce n'est pas « aucun repas ». */
    meals,
    loggedDates,
    /** Une dépense sans le sport du mois, ou sans l'objectif, serait un faux chiffre. */
    energyLoading:
      loading.body || loading.profile || loading.goals || loading.workouts || loading.range,
    /** Les mesures ne se lisent pas : ce n'est pas « aucune mesure ». */
    failed: rows === undefined && !loading.body,
    ...measures,
    lastWeighIn: measures.weights.at(-1) ?? null,
    needsKcal,
    intake,
    intakeReading:
      intake && calories.goal !== null && loggedDates
        ? readIntake({
            intake,
            targetKcal: calories.goal,
            completeDates: loggedDates,
            today,
          })
        : null,
    goalDoubt: goal
      ? buildGoalDoubt({
          targetWeightKg: goal.targetWeightKg,
          targetBodyFatPercent: goal.targetBodyFatPercent,
          projectedWeightKg: goal.bodyFatProjection.projectedWeightAtTargetBFKg,
          measure: measures.fatMeasure,
          sex: profile.sex,
        })
      : null,
  };
}
