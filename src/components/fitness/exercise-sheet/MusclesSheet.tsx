import { useMemo } from "react";
import { Dumbbell } from "lucide-react";
import { BodyShotView } from "@/components/fitness/hand/BodyShotView";
import { DragSheet } from "@/components/shared/DragSheet";
import { PLAIN_CARD, SOFT_TEXT } from "@/components/shared/noteStyles";
import {
  ROLE_LABELS,
  type MuscleContribution,
  type MuscleRole,
  type TraitImpact,
} from "@/lib/fitness/analysis";
import type { MuscleId } from "@/lib/fitness/muscleMapping";
import { RECOVERY_LABELS, type RecoveryStatus } from "@/lib/fitness/recovery";
import { cn } from "@/lib/utils";

const ROLES: readonly MuscleRole[] = ["primary", "secondary", "stabilizer"];
const HEAT: Record<MuscleRole, 1 | 2 | 4> = { primary: 4, secondary: 2, stabilizer: 1 };
const RECOVERY: Record<RecoveryStatus, { label: string; tone: string }> = {
  ready: { label: RECOVERY_LABELS.ready, tone: "text-emerald-400" },
  recovering: { label: RECOVERY_LABELS.recovering, tone: "text-warning" },
  fatigued: { label: RECOVERY_LABELS.fatigued, tone: "text-destructive" },
  // Absent des dernières séances : dit à propos d'un muscle, « Inconnu » ne veut rien dire.
  unknown: { label: "Pas travaillé", tone: "text-[#a9a9b8]" },
};

/** « Muscles » : le corps allumé, chaque muscle et son repos, ce que l'exercice développe. */
export function MusclesSheet({
  open,
  muscles,
  impact,
  equipment,
  onClose,
}: {
  open: boolean;
  muscles: readonly MuscleContribution[];
  impact: readonly TraitImpact[];
  equipment: string | null;
  onClose: () => void;
}) {
  const heat = useMemo(
    () => new Map<MuscleId, 1 | 2 | 4>(muscles.map(({ id, role }) => [id, HEAT[role]])),
    [muscles],
  );
  return (
    <DragSheet above open={open} title="Muscles" onClose={onClose}>
      <div className="flex flex-col gap-4 pb-4">
        <div className="mx-auto grid w-full max-w-[290px] grid-cols-2 gap-6">
          {(["anterior", "posterior"] as const).map((view) => (
            <BodyShotView key={view} body={{ view, crop: "upper", heat }} />
          ))}
        </div>

        {ROLES.map((role) => {
          const group = muscles.filter((muscle) => muscle.role === role);
          if (group.length === 0) return null;
          return (
            <section key={role} aria-label={ROLE_LABELS[role]} className={PLAIN_CARD}>
              <h3 className="text-[15px] font-bold">
                {ROLE_LABELS[role]}
                {group.length > 1 && "s"}
              </h3>
              <ul className="mt-2 flex flex-col gap-1.5">
                {group.map(({ id, label, recovery }) => (
                  <li key={id} className="flex justify-between gap-3 text-[14.5px]">
                    {label}
                    <span className={cn("font-semibold", RECOVERY[recovery].tone)}>
                      {RECOVERY[recovery].label}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        {impact.length > 0 && (
          <section aria-label="Ce qu'il développe" className={PLAIN_CARD}>
            <h3 className="text-[15px] font-bold">Ce qu'il développe</h3>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
              {impact.map(({ trait, label, score }) => (
                <div key={trait}>
                  <div className="flex justify-between text-[13px]">
                    <dt>{label}</dt>
                    <dd className="font-semibold text-[#c3c3cf]">{score}</dd>
                  </div>
                  <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-primary-bright"
                      style={{ width: `${Math.max(4, Math.min(100, score))}%` }}
                    />
                  </div>
                </div>
              ))}
            </dl>
          </section>
        )}
        {equipment && (
          <p className={cn(SOFT_TEXT, "flex items-center justify-center gap-2")}>
            <Dumbbell aria-hidden className="h-4 w-4" />
            Matériel : {equipment}
          </p>
        )}
      </div>
    </DragSheet>
  );
}
