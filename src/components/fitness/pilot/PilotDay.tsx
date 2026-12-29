import { useCallback, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarDays, Loader2, Plus } from "lucide-react";
import { MarksCard } from "@/components/fitness/pilot/MarksCard";
import { SessionProfile } from "@/components/fitness/pilot/SessionProfile";
import { WeekRail } from "@/components/fitness/pilot/WeekRail";
import { WeeklyPlanSheet } from "@/components/fitness/plan/WeeklyPlanSheet";
import { DoneSessionFlow } from "@/components/fitness/session/DoneSessionFlow";
import { Skeleton } from "@/components/ui/skeleton";
import { useBodyweightKg } from "@/hooks/useBodyTracking";
import { useLaunchTemplate } from "@/hooks/useLaunchTemplate";
import { useWeekPlanView } from "@/hooks/useWeekPlanView";
import { useTrainingHistory } from "@/hooks/use-fitness";
import { useWorkoutTemplates } from "@/hooks/useWorkoutTemplates";
import type { DoneSessionTarget } from "@/lib/fitness/doneSession";
import { describeLoad, describeSets, setProfile } from "@/lib/fitness/pilot";
import { describePilotDay, type PilotDayAction, type PilotDayRow } from "@/lib/fitness/pilotDay";
import { cn } from "@/lib/utils";

/** « Dos + Avant-bras » tient sur une ligne ; un nom plus long rapetisse avant de se couper. */
const titleSize = (title: string) =>
  title.length <= 16 ? "text-[52px]" : title.length <= 26 ? "text-[42px]" : "text-[34px]";

const ABOVE_NAV = "calc(var(--bottom-nav-height, 5.75rem) + 0.5rem)";

/**
 * Le gros bouton flotte-t-il au-dessus de la liste, ou a-t-il rejoint sa place ? Le repère, posé
 * sous lui à la hauteur de la barre du bas, entre à l'écran au moment exact où il se pose.
 */
function useFloating(): [floating: boolean, marker: (node: HTMLElement | null) => void] {
  const [floating, setFloating] = useState(true);
  const marker = useCallback((node: HTMLElement | null) => {
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([{ isIntersecting, boundingClientRect }]) =>
      setFloating(!isIntersecting && boundingClientRect.top > 0),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [floating, marker];
}

/**
 * Le Pilote, avant la séance : la semaine, le jour choisi exercice par exercice, un seul gros
 * bouton. Ce que l'écran dit et ce que ses boutons font est décidé par `describePilotDay`.
 */
export function PilotDay({ onChooseOther }: { onChooseOther: () => void }) {
  const view = useWeekPlanView();
  const { data: templates } = useWorkoutTemplates();
  const { data: workouts } = useTrainingHistory();
  const bodyweightKg = useBodyweightKg();
  const { launch, isPending } = useLaunchTemplate();
  const navigate = useNavigate();
  const [picked, setPicked] = useState<string | null>(null);
  // La séance démarrée met un instant à remplacer cet écran : le bouton reste pris d'ici là.
  const [launched, setLaunched] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [doneTarget, setDoneTarget] = useState<DoneSessionTarget | null>(null);
  const [floating, floatingMarker] = useFloating();

  const day =
    view.week.find((d) => d.date === picked) ??
    view.week.find((d) => d.date === view.today) ??
    view.week[0];
  const content = view.isLoading
    ? null
    : describePilotDay({
        day,
        today: view.today,
        week: view.week,
        hasPlan: view.hasPlan,
        templates,
        workouts,
      });
  const busy = isPending || launched;
  // Un exercice à marque est déjà dans la carte : la liste ne le répète pas.
  const marked = new Set(content?.marks.map((mark) => mark.key));
  const rest = content?.rows.filter((row) => !marked.has(row.key)) ?? [];

  const run = async (action: PilotDayAction) => {
    if (busy) return;
    switch (action.type) {
      case "start":
      case "log-course": {
        const template = templates?.find((t) => t.id === action.templateId);
        if (template && (await launch(template))) setLaunched(action.type === "start");
        return;
      }
      case "log-done":
        setDoneTarget(action.target);
        return;
      case "review":
        void navigate({ to: "/chroniques", search: { seance: action.workoutId } });
        return;
      case "plan":
        setPlanOpen(true);
        return;
      case "choose":
        onChooseOther();
        return;
    }
  };

  return (
    <section aria-label="Ma séance" className="flex flex-col">
      <WeekRail
        week={view.week}
        selected={day.date}
        templatesById={view.templatesById}
        onSelect={setPicked}
      />

      {!content ? (
        <Skeleton className="mt-5 h-[420px] w-full rounded-3xl" aria-busy="true" />
      ) : (
        <>
          <h1
            className={cn(
              "mt-5 text-balance break-words font-card font-extrabold tracking-[-0.5px]",
              titleSize(content.title),
              "leading-[0.95]",
            )}
          >
            {content.title}
          </h1>
          <p className="mt-1.5 text-[15px] leading-5 text-muted-foreground">{content.detail}</p>

          {content.rows.length > 0 && (
            <>
              {content.preview && (
                <h2 className="mt-5 font-card text-[26px] font-bold leading-none">
                  {content.preview}
                </h2>
              )}
              <SessionProfile
                className="mt-4 h-24"
                profile={setProfile(content.rows, bodyweightKg)}
                toneOf={() =>
                  content.preview ? "bg-white/20" : "bg-gradient-to-b from-primary-glow to-primary"
                }
              />
              <MarksCard marks={content.marks} />
              {content.marks.length > 0 && rest.length > 0 && (
                <h2 className="mt-5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#c9c9d4]">
                  Comme d'habitude
                </h2>
              )}
              <ul className="mt-3">
                {rest.map((row) => (
                  <ExerciseLine key={row.key} row={row} />
                ))}
              </ul>
            </>
          )}

          {content.primary && (
            <div className="sticky z-10 mt-5 flex gap-2.5" style={{ bottom: ABOVE_NAV }}>
              <div
                aria-hidden
                className={cn(
                  "pointer-events-none absolute -inset-x-5 -bottom-2 -top-8 -z-10 bg-gradient-to-t from-background via-background via-70% to-transparent transition-opacity",
                  !floating && "opacity-0",
                )}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(content.primary!.action)}
                className={cn(
                  "flex h-[72px] flex-1 items-center justify-center rounded-3xl px-3 font-card font-extrabold active:scale-[0.98]",
                  content.primary.label.length > 12 ? "text-[25px]" : "text-[30px]",
                  content.isDue
                    ? "bg-primary-bright text-background"
                    : "border border-white/15 bg-secondary text-foreground",
                )}
              >
                {busy ? (
                  <Loader2 aria-label="Un instant" className="h-7 w-7 animate-spin" />
                ) : (
                  content.primary.label
                )}
              </button>
              {content.secondary && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(content.secondary!.action)}
                  className="h-[72px] w-28 shrink-0 rounded-3xl border border-white/15 bg-secondary px-2 text-[14px] font-semibold leading-[18px] active:scale-[0.98]"
                >
                  {content.secondary.label}
                </button>
              )}
            </div>
          )}
          <div ref={floatingMarker} aria-hidden className="relative" style={{ top: ABOVE_NAV }} />
        </>
      )}

      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <ShortcutButton icon={Plus} label="Autre séance" onClick={onChooseOther} />
        <ShortcutButton icon={CalendarDays} label="Ma semaine" onClick={() => setPlanOpen(true)} />
      </div>

      {/* La barre du bas est translucide : ce qui défile dessous s'éteint avant ses mots. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[5] mx-auto h-[calc(var(--bottom-nav-height,5.75rem)+1.5rem)] max-w-[430px] bg-[linear-gradient(to_top,var(--background)_calc(100%-1.5rem),transparent)]"
      />

      {planOpen && <WeeklyPlanSheet onClose={() => setPlanOpen(false)} />}
      {doneTarget && <DoneSessionFlow target={doneTarget} onClose={() => setDoneTarget(null)} />}
    </section>
  );
}

function ExerciseLine({ row }: { row: PilotDayRow }) {
  return (
    <li className="flex min-h-8 items-center gap-2.5 border-t border-white/[0.07] py-1">
      <span className="min-w-0 flex-1 text-[15px] font-medium leading-[19px]">{row.name}</span>
      {row.sets.length > 0 && (
        <>
          <span className="shrink-0 text-[14px] tabular-nums text-muted-foreground">
            {describeSets(row.sets)}
          </span>
          <span className="min-w-[62px] shrink-0 text-right font-card text-[19px] font-bold leading-none">
            {describeLoad(row.sets)}
          </span>
        </>
      )}
    </li>
  );
}

function ShortcutButton({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof Plus;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-white/[0.06] text-[14px] font-semibold active:scale-[0.98]"
    >
      <Icon aria-hidden className="h-4 w-4 text-muted-foreground" />
      {label}
    </button>
  );
}
