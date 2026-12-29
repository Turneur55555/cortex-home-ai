import { useState, type FormEvent } from "react";
import { GOAL_LABELS, RatePicker, Segmented } from "@/components/fitness/GoalPickers";
import { Field, Sheet, SubmitButton } from "@/components/shared/FormComponents";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import { useCreatePhysicalGoal } from "@/hooks/usePhysicalGoal";
import { localDateYMD } from "@/lib/dates";
import type { SelectedBodyComposition } from "@/lib/fitness/bodyCompositionForNutrition";
import type { CalorieStrategyGoal, TargetRate } from "@/lib/fitness/calorieStrategy";
import { computeGoalTrajectory } from "@/lib/fitness/goalTrajectory";
import { validatePhysicalGoalInput } from "@/lib/fitness/physicalGoal";
import {
  formatSignedKg,
  formatWeightKg,
  weightAtBodyFat,
  type BodyFatMeasure,
} from "@/lib/fitness/weightLog";

/** Vide : rien de visé. Illisible : `NaN`, que la validation refuse. */
const read = (text: string) => (text.trim() === "" ? null : Number(text.replace(",", ".")));

/** Choisir un objectif : ce qu'il demande se lit avant de l'enregistrer. Il remplace celui en cours. */
export function PhysicalGoalSheet({
  onClose,
  currentWeightKg,
  selectedBodyComposition: composition,
  fatMeasure,
  defaultGoal,
}: {
  onClose: () => void;
  currentWeightKg: number | null;
  /** L'estimation de l'app : c'est elle qu'on enregistre comme point de départ. */
  selectedBodyComposition: SelectedBodyComposition | null;
  /** La dernière masse grasse mesurée, quelle que soit la méthode : elle donne le poids visé. */
  fatMeasure: BodyFatMeasure | null;
  defaultGoal: CalorieStrategyGoal;
}) {
  const create = useCreatePhysicalGoal();
  const [goal, setGoal] = useState(defaultGoal);
  const [rate, setRate] = useState<TargetRate>("moderate");
  const [weight, setWeight] = useState("");
  const [bodyFat, setBodyFat] = useState("");

  const targetRate = goal === "maintenance" ? null : rate;
  const targetWeightKg = goal === "maintenance" ? null : read(weight);
  const targetBodyFatPercent = read(bodyFat);
  const startingBodyFatPercent = composition?.bodyFatPercent ?? null;
  const validation = validatePhysicalGoalInput({
    goal,
    targetRate,
    targets: { targetWeightKg, targetBodyFatPercent },
    starting: { startingWeightKg: currentWeightKg, startingBodyFatPercent },
  });
  const isValid = validation.status === "valid";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isValid) return;
    create.mutate(
      {
        goal,
        targetRate,
        startedAt: localDateYMD(),
        startingWeightKg: currentWeightKg,
        startingBodyFatPercent,
        startingBodyFatMethod: composition?.method ?? null,
        startingLeanMassKg: composition?.leanMassKg ?? null,
        targetWeightKg,
        targetBodyFatPercent,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Sheet title="Ton objectif" onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-4">
        <div className="flex flex-col gap-2">
          <Segmented
            options={GOAL_LABELS}
            value={goal}
            onChange={(next) => {
              setGoal(next);
              setRate("moderate");
            }}
          />
          <RatePicker goal={goal} value={rate} onChange={setRate} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {goal !== "maintenance" && (
            <Field
              id="objectif-poids"
              label="Poids visé (kg)"
              inputMode="decimal"
              value={weight}
              onChange={setWeight}
              placeholder={currentWeightKg === null ? undefined : formatWeightKg(currentWeightKg)}
            />
          )}
          <Field
            id="objectif-gras"
            label="Gras visé (%), si tu veux"
            inputMode="decimal"
            value={bodyFat}
            onChange={setBodyFat}
            placeholder={
              startingBodyFatPercent === null ? undefined : formatWeightKg(startingBodyFatPercent)
            }
          />
        </div>

        {isValid ? (
          <Preview
            goal={goal}
            targetRate={targetRate}
            currentWeightKg={currentWeightKg}
            targetWeightKg={targetWeightKg}
            fatMeasure={fatMeasure}
            targetBodyFatPercent={targetBodyFatPercent}
          />
        ) : (
          <ul role="alert" className="text-[13px] leading-snug text-warning">
            {validation.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        )}
        <SubmitButton pending={create.isPending} disabled={!isValid}>
          Choisir cet objectif
        </SubmitButton>
      </form>
    </Sheet>
  );
}

/** Le rythme, la durée, et ce que le taux de gras visé donnerait en kilos. */
function Preview({
  goal,
  targetRate,
  currentWeightKg,
  targetWeightKg,
  fatMeasure,
  targetBodyFatPercent,
}: {
  goal: CalorieStrategyGoal;
  targetRate: TargetRate | null;
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  fatMeasure: BodyFatMeasure | null;
  targetBodyFatPercent: number | null;
}) {
  const path = computeGoalTrajectory({ goal, targetRate, currentWeightKg, targetWeightKg });
  const weightAtTarget = weightAtBodyFat(fatMeasure, targetBodyFatPercent);
  const { weeklyTargetChangeKg: weekly, estimatedDurationWeeks: weeks, maintenanceZoneKg } = path;
  const lines = [
    currentWeightKg === null && "Pèse-toi d'abord : sans ton poids, impossible d'estimer la durée.",
    path.status === "already_at_target" && "Tu y es déjà, à quelques grammes près.",
    maintenanceZoneKg &&
      `Rester entre ${formatWeightKg(maintenanceZoneKg.minKg)} et ${formatWeightKg(maintenanceZoneKg.maxKg)} kg.`,
    path.status === "ok" &&
      weekly !== null &&
      (weeks === null
        ? `Environ ${formatSignedKg(weekly)} kg par semaine.`
        : `Environ ${weeks} semaine${weeks > 1 ? "s" : ""}, à ${formatSignedKg(weekly)} kg par semaine.`),
    weightAtTarget !== null &&
      `À ${formatWeightKg(targetBodyFatPercent!)} % de gras, tu pèserais environ ${formatWeightKg(weightAtTarget)} kg si tu gardes tout ton muscle.`,
    targetBodyFatPercent !== null &&
      fatMeasure === null &&
      "Mesure ta masse grasse pour savoir à quel poids cela correspond.",
  ].filter((line) => typeof line === "string");
  if (lines.length === 0) return null;
  return (
    <div className="rounded-2xl bg-white/[0.05] p-3.5">
      {lines.map((line) => (
        <p key={line} className={`mt-1.5 first:mt-0 ${SOFT_TEXT}`}>
          {line}
        </p>
      ))}
    </div>
  );
}
