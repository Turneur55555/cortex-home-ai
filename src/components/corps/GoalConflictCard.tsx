import { toast } from "sonner";
import {
  KICKER,
  MAIN_BUTTON,
  NOTE_CARD,
  SOFT_BUTTON,
  SOFT_TEXT,
} from "@/components/shared/noteStyles";
import { useBodyMeasurements } from "@/hooks/useBodyTracking";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useUpdatePhysicalGoalTargets } from "@/hooks/usePhysicalGoal";
import type { SanteFacts } from "@/hooks/useSanteFacts";
import {
  conflictingTargetWeight,
  formatWeightKg as kg,
  latestBodyFat,
  weightAtBodyFat,
} from "@/lib/fitness/weightLog";

/** « Objectif à revoir » : quand le poids et la masse grasse visés ne décrivent pas le même corps. */
export function GoalConflictCard({ goal }: { goal: SanteFacts["physicalGoal"] }) {
  const update = useUpdatePhysicalGoalTargets();
  const today = useLocalToday();
  const { data: measures } = useBodyMeasurements();
  if (!goal || goal.targetWeightKg == null || goal.targetBodyFatPercent == null) return null;

  const { id, targetWeightKg, targetBodyFatPercent } = goal;
  const better = conflictingTargetWeight({
    targetWeightKg,
    targetBodyFatPercent,
    projectedWeightKg:
      goal.bodyFatProjection.projectedWeightAtTargetBFKg ??
      weightAtBodyFat(latestBodyFat(measures ?? [], today), targetBodyFatPercent),
  });
  if (better === null) return null;

  const choose = (
    targets: { targetWeightKg: number; targetBodyFatPercent: number | null },
    done: string,
  ) =>
    update.mutate(
      { id, ...targets },
      {
        onSuccess: () =>
          toast.success(done, {
            action: {
              label: "Annuler",
              onClick: () => update.mutate({ id, targetWeightKg, targetBodyFatPercent }),
            },
            duration: 8000,
          }),
      },
    );
  const fat = `${kg(targetBodyFatPercent)} %`;
  return (
    <section aria-label="Objectif à revoir" className={NOTE_CARD}>
      <p className={KICKER}>Objectif à revoir</p>
      <h2 className="mt-2 text-base font-bold leading-snug">
        {kg(targetWeightKg)} kg et {fat} de masse grasse ne vont pas ensemble
      </h2>
      <p className={`mt-0.5 ${SOFT_TEXT}`}>
        Avec ton muscle d'aujourd'hui, {fat} correspond à environ {kg(better)} kg.
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={update.isPending}
          onClick={() =>
            choose(
              { targetWeightKg: better, targetBodyFatPercent },
              `Objectif : ${kg(better)} kg et ${fat}`,
            )
          }
          className={`${MAIN_BUTTON} flex-[1.25]`}
        >
          Viser {kg(better)} kg
        </button>
        <button
          type="button"
          disabled={update.isPending}
          onClick={() =>
            choose(
              { targetWeightKg, targetBodyFatPercent: null },
              `Objectif : ${kg(targetWeightKg)} kg, sans cible de masse grasse`,
            )
          }
          className={`${SOFT_BUTTON} flex-1`}
        >
          Garder {kg(targetWeightKg)} kg
        </button>
      </div>
    </section>
  );
}
