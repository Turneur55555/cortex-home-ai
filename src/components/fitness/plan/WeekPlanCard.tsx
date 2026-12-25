import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { WeekStrip } from "@/components/fitness/plan/WeekStrip";
import { WeeklyPlanSheet } from "@/components/fitness/plan/WeeklyPlanSheet";
import { useWeekPlanView } from "@/hooks/useWeekPlanView";
import type { WeekSummary } from "@/lib/fitness/weeklyPlan";

/** « 2 / 5 faites », avec les séances en plus mentionnées comme un bonus — jamais comme un manque. */
function describeProgress(summary: WeekSummary): string {
  if (summary.plannedDays === 0) return "Semaine de repos";
  const base = `${summary.doneDays} / ${summary.plannedDays} faites`;
  return summary.extraDays > 0 ? `${base} · +${summary.extraDays} en plus` : base;
}

/**
 * La semaine en cours d'un coup d'œil, sur l'Accueil, et l'accès pour la modifier. L'écran Séances
 * a sa propre semaine (`components/fitness/pilot/WeekRail.tsx`).
 *
 * Sans plan, ou pendant le chargement : rien. La Carte du jour, juste au-dessus, porte déjà
 * l'invitation à planifier et son propre squelette.
 */
export function WeekPlanCard() {
  const view = useWeekPlanView();
  const [open, setOpen] = useState(false);

  if (view.isLoading || !view.hasPlan) return null;

  return (
    <>
      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.03] p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5">
            <CalendarDays aria-hidden className="h-3.5 w-3.5 text-muted-foreground" />
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Ton rythme
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {describeProgress(view.summary)}
            </span>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex min-h-[32px] items-center rounded-full bg-white/[0.06] px-3 text-[11px] font-semibold text-foreground active:scale-95"
            >
              Modifier
            </button>
          </div>
        </div>
        <WeekStrip week={view.week} templatesById={view.templatesById} />
      </section>

      {open && <WeeklyPlanSheet onClose={() => setOpen(false)} />}
    </>
  );
}
