import { useState } from "react";
import { toast } from "sonner";
import { monthLong } from "@/components/corps/chartAxis";
import { DragSheet } from "@/components/shared/DragSheet";
import { SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useAuth } from "@/hooks/use-auth";
import { useUpdatePhysicalGoalTargets } from "@/hooks/usePhysicalGoal";
import type { SanteFacts } from "@/hooks/useSanteFacts";
import type { GoalDoubt } from "@/lib/fitness/bodyBoard";
import { formatWeightKg as kg } from "@/lib/fitness/weightLog";
import { readLastKnown, writeLastKnown } from "@/lib/lastKnown";

type Goal = NonNullable<SanteFacts["physicalGoal"]>;

/** « 60 kg » gardé en connaissance de cause : la note ne revient plus pour ce poids-là. */
const KEPT = "goal_kept";

/** Du plus sec au plus facile à tenir. */
const CHOICE_NAMES = ["Très sec", "Athlétique", "En forme, facile à tenir"];

const describeFat = (fatKg: number) =>
  fatKg < 1 ? `que ${Math.round(fatKg * 1000)} g de gras` : `que ${kg(fatKg)} kg de gras`;

/** « Avec ton muscle de novembre, … » : « d'août », « d'octobre », « d'avril » s'élident. */
function muscleOf(date: string): string {
  const month = monthLong(date);
  return /^[aeiouâéèêîôû]/i.test(month) ? `d'${month}` : `de ${month}`;
}

function explain(goal: Goal, doubt: GoalDoubt): string {
  const muscle = `Avec ton muscle ${muscleOf(doubt.measuredOn)}`;
  if (doubt.kind === "conflict") {
    return `${muscle}, ${kg(goal.targetWeightKg!)} kg et ${kg(goal.targetBodyFatPercent!)} % de gras ne vont pas ensemble.`;
  }
  return doubt.fatLeftKg > 0
    ? `${muscle}, il ne te resterait ${describeFat(doubt.fatLeftKg)}.`
    : `${muscle}, il faudrait perdre du muscle pour y arriver.`;
}

/** « 60 kg, un objectif à revoir » : quand le poids visé ne peut pas être atteint sans fondre. */
export function GoalDoubtNote({ goal, doubt }: { goal: Goal; doubt: GoalDoubt }) {
  const userId = useAuth().user?.id ?? null;
  const update = useUpdatePhysicalGoalTargets();
  const [open, setOpen] = useState(false);
  const signature = `${goal.id}:${goal.targetWeightKg}:${goal.targetBodyFatPercent}`;
  const [kept, setKept] = useState(() => readLastKnown<string>(userId, KEPT)?.data ?? null);
  if (kept === signature) return null;

  const target = `${kg(goal.targetWeightKg!)} kg`;
  const { id, targetWeightKg, targetBodyFatPercent } = goal;
  const choose = ({ percent, weightKg }: GoalDoubt["choices"][number]) => {
    setOpen(false);
    update.mutate(
      // Un taux visé suit le poids, sinon les deux se contrediraient de nouveau.
      {
        id,
        targetWeightKg: weightKg,
        targetBodyFatPercent: targetBodyFatPercent === null ? null : percent,
      },
      {
        onSuccess: () =>
          toast.success(`Objectif : ${kg(weightKg)} kg`, {
            action: {
              label: "Annuler",
              onClick: () => update.mutate({ id, targetWeightKg, targetBodyFatPercent }),
            },
            duration: 8000,
          }),
      },
    );
  };
  const keep = () => {
    setOpen(false);
    setKept(signature);
    if (userId) writeLastKnown(userId, KEPT, signature);
  };

  return (
    <div className="mt-3.5 flex items-center gap-3 rounded-[22px] border-[1.5px] border-warning/45 bg-warning/[0.07] py-3.5 pl-4 pr-3.5">
      <div className="min-w-0 flex-1">
        <h3 className="text-[14.5px] font-bold">{target}, un objectif à revoir</h3>
        <p className="mt-0.5 text-[13px] leading-[1.45] text-[#c3c3cf]">{explain(goal, doubt)}</p>
      </div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${SOFT_BUTTON} shrink-0 rounded-[14px]`}
      >
        Revoir
      </button>

      <DragSheet
        open={open}
        title="Ton objectif"
        subtitle={explain(goal, doubt)}
        onClose={() => setOpen(false)}
      >
        <p className={SOFT_TEXT}>À muscle égal, voilà ce que tu peux viser :</p>
        <ul className="mt-2">
          {doubt.choices.map((choice, index) => (
            <li key={choice.percent} className="border-t border-white/[0.07] first:border-t-0">
              <button
                type="button"
                disabled={update.isPending}
                onClick={() => choose(choice)}
                className="flex min-h-[64px] w-full items-center justify-between gap-3 text-left active:opacity-70"
              >
                <span>
                  <span className="block text-[15px] font-bold">{CHOICE_NAMES[index]}</span>
                  <span className="block text-[12.5px] text-[#a3a3b3]">
                    environ {choice.percent} % de gras
                  </span>
                </span>
                <span className="font-card text-[34px] font-extrabold leading-none text-primary-glow">
                  {kg(choice.weightKg)} kg
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={keep} className={`${SOFT_BUTTON} mb-3 mt-3 w-full`}>
          Garder {target}
        </button>
      </DragSheet>
    </div>
  );
}
