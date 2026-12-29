import { useCallback, useMemo, useState } from "react";
import { CalendarDays, Copy, Pencil, Plus, Sparkles, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import {
  ExerciseActionsMenu,
  type ExerciseMenuAction,
} from "@/components/fitness/ExerciseActionsMenu";
import { StartWorkoutSheet } from "@/components/fitness/StartWorkoutSheet";
import { CardScreen, HeaderButton } from "@/components/fitness/cards/CardScreen";
import { BodyShotView } from "@/components/fitness/hand/BodyShotView";
import { DayChoices } from "@/components/fitness/hand/DayChoices";
import { GhostSession, SessionCard } from "@/components/fitness/hand/HandCards";
import { useCardDrag } from "@/components/fitness/hand/useCardDrag";
import { WeekSlots } from "@/components/fitness/hand/WeekSlots";
import { TemplateEditorSheet } from "@/components/fitness/templates/TemplateEditorSheet";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DragSheet } from "@/components/shared/DragSheet";
import { SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useTrainingHistory } from "@/hooks/use-fitness";
import { useLaunchTemplate } from "@/hooks/useLaunchTemplate";
import { useWeekPlanView } from "@/hooks/useWeekPlanView";
import { useSetPlanDay } from "@/hooks/useWeeklyPlan";
import {
  useDeleteWorkoutTemplates,
  useDuplicateWorkoutTemplate,
  useWorkoutTemplates,
  type WorkoutTemplateRow,
} from "@/hooks/useWorkoutTemplates";
import { courseWeek } from "@/lib/fitness/courseWeek";
import {
  bodyOfExercises,
  bodyOfPlanDay,
  buildHand,
  type BodyShot,
  type HandCard,
} from "@/lib/fitness/sessionHand";
import {
  DAY_NAMES,
  ISO_DAYS,
  describePlanDay,
  type IsoDay,
  type PlanDayInput,
  type TemplateSummary,
  type WeekDayView,
} from "@/lib/fitness/weeklyPlan";
import { cn } from "@/lib/utils";

const MENU_TRIGGER =
  "flex h-11 w-9 items-center justify-center rounded-full text-[#c3c3cf] active:bg-white/10";

/** La semaine est-elle collée en haut ? Le repère, posé juste au-dessus d'elle, est alors sorti. */
function useStuck(): [stuck: boolean, marker: (node: HTMLElement | null) => void] {
  const [stuck, setStuck] = useState(false);
  const marker = useCallback((node: HTMLElement | null) => {
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([{ isIntersecting }]) => setStuck(!isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [stuck, marker];
}

/** Les séances proposées pour un jour : celles de la main d'abord. */
const inHandOrder = (
  cards: readonly HandCard[],
  templatesById: ReadonlyMap<string, TemplateSummary>,
) => cards.flatMap(({ template }) => templatesById.get(template.id) ?? []);

/**
 * « MES SÉANCES », TA MAIN (demande de Nathan, 29/12/2026) : la semaine et les séances sauvegardées sur
 * un seul écran. Toucher une carte lance la séance (ou note le cours), la glisser sur un jour la
 * programme. Remplace « Autre séance », la liste des modèles et « Mon rythme ».
 */
export function SessionHand({
  onClose,
  onStarted,
  onCoach,
}: {
  onClose: () => void;
  /** Une séance vient de démarrer : à l'appelant de la montrer. */
  onStarted: () => void;
  onCoach: () => void;
}) {
  const view = useWeekPlanView();
  const { data: templates, isLoading: templatesLoading } = useWorkoutTemplates();
  const { data: workouts } = useTrainingHistory();
  const { launch, isPending: launching } = useLaunchTemplate();
  const setDay = useSetPlanDay();
  const remove = useDeleteWorkoutTemplates();
  const duplicate = useDuplicateWorkoutTemplate();

  const [openDay, setOpenDay] = useState<IsoDay | null>(null);
  const [toSchedule, setToSchedule] = useState<WorkoutTemplateRow | null>(null);
  const [editing, setEditing] = useState<WorkoutTemplateRow | "new" | null>(null);
  const [toDelete, setToDelete] = useState<WorkoutTemplateRow[] | null>(null);
  const [freeOpen, setFreeOpen] = useState(false);
  const [launchedId, setLaunchedId] = useState<string | null>(null);

  const [stuck, top] = useStuck();

  const { hand, neverPlayed } = useMemo(
    () =>
      buildHand({
        templates: templates ?? [],
        workouts: workouts ?? [],
        week: view.week,
        today: view.today,
        courses: courseWeek(workouts ?? [], view.today),
      }),
    [templates, workouts, view.week, view.today],
  );
  const cards = [...hand, ...neverPlayed];

  /** Un jour fait montre ce qui a été fait, les autres ce qui est prévu. */
  const bodies = useMemo(() => {
    const byDate = new Map<string, BodyShot | null>();
    for (const day of view.week) {
      const done = (workouts ?? [])
        .filter(({ id }) => day.workoutIds.includes(id))
        .flatMap(({ exercises }) => exercises ?? [])
        .map(({ name, sets }) => ({ name, sets: sets ?? 1 }));
      byDate.set(
        day.date,
        done.length > 0 ? bodyOfExercises(done) : bodyOfPlanDay(day.plan, templates ?? []),
      );
    }
    return byDate;
  }, [view.week, workouts, templates]);

  const play = async (card: HandCard<WorkoutTemplateRow>) => {
    if (launching) return;
    if (card.isCourse && courseWeek(workouts ?? [], view.today).byDate.has(view.today)) {
      toast.info(`${card.template.name} est déjà noté aujourd'hui.`);
      return;
    }
    setLaunchedId(card.template.id);
    const started = await launch(card.template);
    setLaunchedId(null);
    if (started && !card.isCourse) onStarted();
  };

  const save = (dayOfWeek: IsoDay, input: PlanDayInput | null, said: string) => {
    if (setDay.isPending) return;
    setDay.mutate(
      { dayOfWeek, input },
      {
        onSuccess: () => {
          setOpenDay(null);
          setToSchedule(null);
          toast.success(said);
        },
      },
    );
  };
  const schedule = (template: { id: string; name: string }, day: IsoDay) =>
    save(
      day,
      { kind: "template", templateId: template.id },
      `${template.name}, chaque ${DAY_NAMES[day].toLowerCase()}`,
    );

  const { flight, dragProps } = useCardDrag((id, day) => {
    const card = cards.find(({ template }) => template.id === id);
    if (card) schedule(card.template, day);
  });
  const flying = cards.find(({ template }) => template.id === flight?.id);

  const menuOf = ({ template, isCourse }: HandCard<WorkoutTemplateRow>) => {
    const actions: ExerciseMenuAction[] = [
      {
        key: "schedule",
        label: "Programmer un jour",
        icon: <CalendarDays className="h-4 w-4" />,
        onClick: () => setToSchedule(template),
      },
      ...(isCourse
        ? []
        : [
            {
              key: "edit",
              label: "Modifier",
              icon: <Pencil className="h-4 w-4" />,
              onClick: () => setEditing(template),
            },
          ]),
      {
        key: "duplicate",
        label: "Dupliquer",
        icon: <Copy className="h-4 w-4" />,
        disabled: duplicate.isPending,
        onClick: () => duplicate.mutate(template),
      },
      {
        key: "delete",
        label: "Supprimer",
        icon: <Trash2 className="h-4 w-4" />,
        destructive: true,
        onClick: () => setToDelete([template]),
      },
    ];
    return (
      <ExerciseActionsMenu
        title={template.name}
        actions={actions}
        triggerClassName={MENU_TRIGGER}
      />
    );
  };

  const dayPlan = (day: WeekDayView["dayOfWeek"]) =>
    describePlanDay(view.plan[day], view.templatesById).full;

  return (
    <CardScreen
      title="Mes séances"
      onClose={onClose}
      className="z-40"
      actions={
        <HeaderButton label="Nouvelle séance sauvegardée" onClick={() => setEditing("new")}>
          <Plus aria-hidden className="h-[22px] w-[22px]" />
        </HeaderButton>
      }
    >
      {view.isLoading || templatesLoading ? (
        <Skeleton className="mt-4 h-[560px] w-full rounded-3xl" aria-busy="true" />
      ) : (
        <>
          <div ref={top} aria-hidden />
          <div className="sticky top-0 z-20 -mx-5 px-5 pb-2 pt-4">
            <div
              aria-hidden
              className={cn(
                "absolute inset-x-0 bottom-0 top-[calc(-1*var(--screen-top))] -z-10 bg-background/80 backdrop-blur-xl transition-opacity [mask-image:linear-gradient(#000_90%,transparent)]",
                !stuck && "opacity-0",
              )}
            />
            <WeekSlots
              week={view.week}
              bodyOf={(day) => bodies.get(day.date) ?? null}
              templatesById={view.templatesById}
              over={flight?.over ?? null}
              onDay={setOpenDay}
            />
          </div>

          <h2 className="mt-4 text-[19px] font-extrabold tracking-tight">Ta main</h2>
          {hand.length > 0 ? (
            <>
              <p className={`mt-0.5 ${SOFT_TEXT}`}>
                <b className="text-foreground">Touche une carte</b>, la séance démarre.{" "}
                <b className="text-foreground">Garde le doigt dessus et glisse-la</b> sur un jour,
                elle est programmée.
              </p>
              <ul className="mt-3.5 grid grid-cols-2 gap-[13px]">
                {hand.map((card) => (
                  <SessionCard
                    key={card.template.id}
                    card={card}
                    menu={menuOf(card)}
                    busy={launchedId === card.template.id}
                    lifted={flight?.id === card.template.id}
                    buttonProps={dragProps(card.template.id, () => void play(card))}
                  />
                ))}
              </ul>
            </>
          ) : (
            <p className={`mt-0.5 ${SOFT_TEXT}`}>
              Tes séances sauvegardées deviendront des cartes. Le + en crée une.
            </p>
          )}

          <div className="mt-3.5 grid grid-cols-2 gap-[13px]">
            <button
              type="button"
              onClick={() => setFreeOpen(true)}
              className={cn(SOFT_BUTTON, "h-[50px] gap-2")}
            >
              <Zap aria-hidden className="h-[17px] w-[17px]" />
              Séance libre
            </button>
            <button type="button" onClick={onCoach} className={cn(SOFT_BUTTON, "h-[50px] gap-2")}>
              <Sparkles aria-hidden className="h-[17px] w-[17px]" />
              Coach
            </button>
          </div>

          {neverPlayed.length > 0 && (
            <section className="mt-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[19px] font-extrabold tracking-tight">Jamais jouées</h2>
                <button
                  type="button"
                  onClick={() => setToDelete(neverPlayed.map(({ template }) => template))}
                  className="-mr-2 min-h-11 px-2 text-[13.5px] font-bold text-destructive"
                >
                  Tout effacer
                </button>
              </div>
              <ul className="mt-1.5 grid grid-cols-3 gap-x-2.5 gap-y-3.5">
                {neverPlayed.map((card) => (
                  <GhostSession
                    key={card.template.id}
                    card={card}
                    menu={menuOf(card)}
                    lifted={flight?.id === card.template.id}
                    buttonProps={dragProps(card.template.id, () => void play(card))}
                  />
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {flight && flying && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-[60] w-[104px]"
          style={{ left: flight.x - 52, top: flight.y - 104 }}
        >
          <div
            data-tone={flying.isCourse ? "violet" : "bright"}
            className="cut-card h-[128px] rotate-[-4deg]"
          >
            <div className="cut-card-face flex h-full flex-col items-center justify-start px-2 pt-2.5">
              <BodyShotView
                body={flying.body}
                tone={flying.isCourse ? "violet" : "gold"}
                className="h-[62px] w-[54px]"
              />
              <span className="line-clamp-2 text-center font-card text-[15px] font-extrabold leading-none">
                {flying.template.name}
              </span>
            </div>
          </div>
        </div>
      )}

      <DragSheet
        open={openDay !== null}
        title={openDay ? DAY_NAMES[openDay] : ""}
        subtitle="Ce que tu choisis se répète chaque semaine."
        onClose={() => setOpenDay(null)}
      >
        {openDay && (
          <DayChoices
            plan={view.plan[openDay]}
            templates={view.templatesById && inHandOrder(cards, view.templatesById)}
            busy={setDay.isPending}
            onSave={(input) => save(openDay, input, `${DAY_NAMES[openDay]} enregistré`)}
          />
        )}
      </DragSheet>

      <DragSheet
        open={toSchedule !== null}
        title="Quel jour ?"
        subtitle={toSchedule ? `${toSchedule.name}, chaque semaine.` : undefined}
        onClose={() => setToSchedule(null)}
      >
        <ul className="flex flex-col gap-1.5 pb-2">
          {ISO_DAYS.map((day) => (
            <li key={day}>
              <button
                type="button"
                disabled={setDay.isPending}
                onClick={() => toSchedule && schedule(toSchedule, day)}
                className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl bg-white/[0.07] px-3.5 text-left active:bg-white/[0.13] disabled:opacity-60"
              >
                <span className="text-[14.5px] font-semibold">{DAY_NAMES[day]}</span>
                <span className="min-w-0 truncate text-[12.5px] text-[#a3a3b3]">
                  {dayPlan(day)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DragSheet>

      {editing && (
        <TemplateEditorSheet
          template={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {freeOpen && <StartWorkoutSheet onClose={() => setFreeOpen(false)} onStarted={onStarted} />}
      {toDelete && (
        <ConfirmDialog
          title={
            toDelete.length === 1
              ? `Supprimer ${toDelete[0].name} ?`
              : `Effacer ${toDelete.length} séances jamais jouées ?`
          }
          message={
            toDelete.length === 1
              ? "La carte disparaît de ta main. Les séances déjà faites restent dans tes Chroniques."
              : `${toDelete.map(({ name }) => name).join(", ")}. Tu ne les as jamais lancées.`
          }
          confirmLabel={toDelete.length === 1 ? "Supprimer" : "Tout effacer"}
          pending={remove.isPending}
          onConfirm={() =>
            remove.mutate(
              toDelete.map(({ id }) => id),
              { onSuccess: () => setToDelete(null) },
            )
          }
          onCancel={() => setToDelete(null)}
        />
      )}
    </CardScreen>
  );
}
