import { useRef, useState } from "react";
import { Check, Flame, Pencil } from "lucide-react";
import { WeekStrip } from "@/components/fitness/plan/WeekStrip";
import { WeeklyPlanSheet } from "@/components/fitness/plan/WeeklyPlanSheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useWorkouts } from "@/hooks/use-fitness";
import { useActivityStreak } from "@/hooks/useActivityStreak";
import { useLaunchTemplate } from "@/hooks/useLaunchTemplate";
import { useWeekPlanView } from "@/hooks/useWeekPlanView";
import { useWorkoutTemplates } from "@/hooks/useWorkoutTemplates";
import { COURSES_PER_WEEK, courseWeek } from "@/lib/fitness/courseWeek";
import { courseOfTemplate } from "@/lib/fitness/courses";
import { nextTrainingLine } from "@/lib/fitness/todayCard";
import type { WeekSummary } from "@/lib/fitness/weeklyPlan";

/** À partir de combien de jours d'affilée on affiche la flamme : « 1 » n'est pas une série. */
const MIN_STREAK_SHOWN = 2;

/** « 2 / 5 faites ». Une séance en plus se voit dans la bande (« Bonus »), jamais comme un manque. */
const describeProgress = (summary: WeekSummary): string =>
  summary.plannedDays === 0
    ? "Semaine de repos"
    : `${summary.doneDays} / ${summary.plannedDays} faites`;

/**
 * « Ton rythme » — la semaine en une seule carte sur l'Accueil (Nathan, 26/12/2026) : les séances, les
 * cours (coche violette), la série de jours, et ce qui vient ensuite quand la journée est finie.
 * L'écran Séances a sa propre semaine (`components/fitness/pilot/WeekRail.tsx`).
 *
 * « J'y étais » note le cours d'un toucher, avec « Annuler » (27/12/2026). Un cours par jour : une fois
 * noté, le bouton s'efface jusqu'au lendemain.
 *
 * Sans plan ni cours : rien, la Carte du jour porte déjà l'invitation à planifier. Pendant le
 * chargement, sa place est tenue : la carte joueur, dessous, ne saute plus.
 */
export function WeekPlanCard() {
  const view = useWeekPlanView();
  const streak = useActivityStreak();
  const { data: workouts } = useWorkouts();
  const { data: templates } = useWorkoutTemplates();
  const [open, setOpen] = useState(false);
  const { launch } = useLaunchTemplate();
  const logging = useRef(false);

  const courses = courseWeek(workouts ?? [], view.today);
  const courseTemplate = (templates ?? []).find((template) => courseOfTemplate(template));
  const courseName =
    [...courses.byDate.values()][0] ?? (courseTemplate && courseOfTemplate(courseTemplate)?.name);

  if (view.isLoading) {
    return <Skeleton className="h-[151px] w-full rounded-2xl" aria-busy="true" />;
  }
  if (!view.hasPlan && !courseName) return null;
  const next = nextTrainingLine(view.week, view.today, view.templatesById);
  const remaining = COURSES_PER_WEEK - courses.doneCount;
  const courseClosed = remaining <= 0 || courses.byDate.has(view.today);
  const toLog = courseClosed ? undefined : courseTemplate;

  // Deux touchers rapprochés ne notent qu'un cours.
  const logCourse = async () => {
    if (!toLog || logging.current) return;
    logging.current = true;
    try {
      await launch(toLog);
    } finally {
      logging.current = false;
    }
  };

  return (
    <>
      <section
        aria-label="Ton rythme"
        className="rounded-2xl border border-white/[0.06] bg-white/[0.03] p-3.5"
      >
        <div className="mb-1.5 flex h-8 items-center gap-2 px-0.5">
          <h2 className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Ton rythme
          </h2>
          <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-foreground">
            {describeProgress(view.summary)}
          </span>
          {streak.current >= MIN_STREAK_SHOWN && (
            <span
              role="img"
              aria-label={`${streak.current} jours d'activité d'affilée`}
              className="flex shrink-0 items-center gap-1 rounded-full bg-orange-500/[0.12] px-2.5 py-1 text-[11.5px] font-bold tabular-nums text-orange-300 ring-1 ring-orange-400/30"
            >
              <Flame aria-hidden className="h-3.5 w-3.5" />
              {streak.current}
            </span>
          )}
          <button
            type="button"
            aria-label="Modifier ma semaine"
            onClick={() => setOpen(true)}
            className="-m-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:scale-95"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07]">
              <Pencil aria-hidden className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>

        <WeekStrip
          week={view.week}
          templatesById={view.templatesById}
          coursesByDate={courses.byDate}
        />

        {(next || courseName) && (
          <div className="mt-2 flex min-h-9 items-center gap-3 px-0.5 text-[12px] leading-4 text-[#c9c9d4]">
            <div className="min-w-0 flex-1">
              {next && <p className="truncate">{next}</p>}
              {courseName && (!next || toLog) && (
                <p className="truncate">
                  {courseName}{" "}
                  <b className="tabular-nums text-foreground">
                    {courses.doneCount} / {COURSES_PER_WEEK}
                  </b>{" "}
                  cette semaine
                </p>
              )}
            </div>
            {toLog && (
              <button
                type="button"
                aria-label={`J'y étais : noter un cours de ${courseName}`}
                onClick={() => void logCourse()}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-violet-500 px-4 font-semibold text-white shadow-[0_0_20px_-6px_rgba(167,139,250,0.9)] active:scale-[0.97]"
              >
                <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
                J'y étais
              </button>
            )}
            {courseName && courseClosed && (
              <span className="flex shrink-0 items-center gap-1 font-semibold text-violet-300">
                <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
                {next && `${courseName} ${courses.doneCount} / ${COURSES_PER_WEEK}`}
              </span>
            )}
          </div>
        )}
      </section>

      {open && <WeeklyPlanSheet onClose={() => setOpen(false)} />}
    </>
  );
}
