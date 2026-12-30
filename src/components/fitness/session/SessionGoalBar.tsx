import type { SessionGoal } from "@/lib/fitness/sessionGoal";
import { cn } from "@/lib/utils";

/**
 * L'objectif de séance : la barre dit où tu en es (séries faites sur séries prévues), le volume dit si
 * tu fais mieux que la dernière fois. Un miroir du passé, jamais une consigne de charge.
 */
export function SessionGoalBar({ goal }: { goal: SessionGoal }) {
  const { beaten, setsDone, setsTarget } = goal;
  return (
    <div
      data-beaten={beaten}
      className={cn(
        "rounded-2xl p-4",
        beaten
          ? "bg-primary-bright/15 ring-1 ring-inset ring-primary-bright/50"
          : "bg-white/[0.06]",
      )}
    >
      <p className="flex items-baseline justify-between gap-2 text-[15px] font-bold">
        <span className={cn(beaten && "text-primary-glow")}>{goal.label}</span>
        <span className="tabular-nums">
          {setsDone}
          <span className="font-semibold text-[#c3c3cf]">
            {" "}
            / {setsTarget} série{setsTarget > 1 ? "s" : ""}
          </span>
        </span>
      </p>
      <div
        role="progressbar"
        aria-label="Séries cochées"
        aria-valuemin={0}
        aria-valuemax={setsTarget}
        aria-valuenow={Math.min(setsDone, setsTarget)}
        aria-valuetext={`${setsDone} série${setsDone > 1 ? "s" : ""} sur ${setsTarget}`}
        className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10"
      >
        <div
          className="h-full rounded-full bg-primary-bright transition-[width] duration-500"
          style={{ width: `${Math.round(goal.progress * 100)}%` }}
        />
      </div>
      <p
        className={cn(
          "mt-2 text-[13px] leading-snug",
          beaten ? "text-primary-glow" : "text-[#c3c3cf]",
        )}
      >
        {goal.note}
      </p>
    </div>
  );
}
