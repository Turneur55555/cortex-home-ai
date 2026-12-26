import { useState } from "react";
import { Share2 } from "lucide-react";
import { ExerciseRecordShareSheet } from "./ExerciseRecordShareSheet";
import { useExerciseBest } from "@/hooks/useExerciseBest";
import { formatClock } from "@/lib/fitness/timedSets";
import { cn } from "@/lib/utils";

/** Le record d'un exercice, visible dès l'ouverture de la fiche : la charge, les reps (ou le temps
 *  tenu), le 1RM estimé. */
export function ExerciseRecordCard({ exerciseName }: { exerciseName: string }) {
  const { best, sessionCount, isLoading } = useExerciseBest(exerciseName);
  const [shareOpen, setShareOpen] = useState(false);

  if (isLoading) return <div className="h-[132px] animate-pulse rounded-2xl bg-white/5" />;

  if (sessionCount === 0) {
    return (
      <p className="rounded-2xl border border-border bg-surface/60 p-4 text-center text-xs text-muted-foreground">
        Enregistre ta première série pour voir ton record ici.
      </p>
    );
  }

  return (
    <section aria-label="Ton record" className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[13px] font-bold">Ton record</h3>
        <span className="text-[12px] text-muted-foreground">
          {sessionCount} séance{sessionCount > 1 ? "s" : ""}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        {best.weight > 0 && <Mark value={formatKg(best.weight)} label="kg" main />}
        {best.seconds > 0 ? (
          <Mark value={formatClock(best.seconds)} label="min" />
        ) : (
          <Mark value={best.reps > 0 ? `×${best.reps}` : "—"} label="reps" />
        )}
        {best.weight > 0 && best.oneRM > 0 && best.seconds === 0 && (
          <Mark value={String(Math.round(best.oneRM))} label="kg, 1RM estimé" />
        )}
      </dl>
      {best.weight > 0 && (
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white/[0.06] py-2.5 text-[13px] font-semibold active:scale-[0.99]"
        >
          <Share2 aria-hidden className="h-3.5 w-3.5" />
          Partager mon record
        </button>
      )}
      {shareOpen && (
        <ExerciseRecordShareSheet
          exerciseName={exerciseName}
          best={best}
          onClose={() => setShareOpen(false)}
        />
      )}
    </section>
  );
}

const formatKg = (kg: number) => kg.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

function Mark({ value, label, main = false }: { value: string; label: string; main?: boolean }) {
  return (
    <div className="flex flex-col-reverse rounded-xl bg-white/[0.04] px-1 py-2.5">
      <dt className="mt-1 text-[11px] text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "text-[24px] font-extrabold leading-none tabular-nums",
          main && "text-primary-glow",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
