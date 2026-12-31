import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, Reorder, useDragControls } from "framer-motion";
import { Check, ChevronDown, GripVertical, MoreHorizontal, Plus } from "lucide-react";
import { Portal } from "@/components/Portal";
import { ExercisePicture } from "@/components/fitness/program/ExercisePicture";
import { ProgramCard } from "@/components/fitness/program/ProgramCard";
import { ExerciseMenu, SessionMenu } from "@/components/fitness/program/ProgramMenus";
import {
  useReorderActiveExercises,
  type ActiveExercise,
  type ActiveWorkout,
} from "@/hooks/use-fitness";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useSessionGoal } from "@/hooks/useSessionGoal";
import { nextStep, proposedSets, sessionProgress, setsInOrder } from "@/lib/fitness/pilot";
import {
  bestLine,
  expectedEnd,
  hourLabel,
  markLine,
  remainingLine,
  usualPace,
} from "@/lib/fitness/program";
import { identityKey } from "@/lib/fitness/recentExercises";
import { pastPerformances, type ExerciseHistory } from "@/lib/fitness/startingSets";
import { cn } from "@/lib/utils";

const ROUND =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.09] active:scale-95";
/** Le rail passe par le centre des pastilles (48 px de large). */
const RAIL = "absolute left-[22.5px] w-[3px]";

type Menu = { of: "session" } | { of: "exercise"; id: string };

const isFinished = ({ exercise_sets }: ActiveExercise) =>
  exercise_sets.length > 0 && exercise_sets.every((set) => set.completed);

/**
 * « LE PROGRAMME » (choix de Nathan sur trois maquettes, 30/12/2026) : la vue en liste d'une séance. Ce qui est
 * fait, ce qu'on fait, ce qui reste, sur un écran. L'exercice en cours est déplié ; toucher une autre ligne y
 * passe, ou déplie un exercice fini pour le corriger.
 *
 * Mêmes séries et mêmes mutations que le Pilote (`pilot/PilotView.tsx`) : on passe de l'un à l'autre sans rien perdre.
 */
export function ProgramView({
  workout,
  past,
  history,
  records,
  imageOf,
  startAt,
  busy,
  onPilot,
  onFinish,
  onCancel,
  onAddExercise,
  onOpenCatalog,
  onOpenHistory,
  onOpenStats,
  onLeave,
}: {
  workout: ActiveWorkout;
  /** Les séances passées : elles donnent le rythme habituel. */
  past: Parameters<typeof usualPace>[0];
  /** Les mêmes, par exercice ; `null` tant qu'elles ne sont pas lues. */
  history: ExerciseHistory | null;
  /** La plus lourde charge connue, par identité d'exercice (`identityKey`). */
  records: ReadonlyMap<string, number>;
  imageOf: (exercise: ActiveExercise) => string | null;
  startAt: string | null;
  /** Une clôture est en vol. */
  busy: boolean;
  /** « Une série à la fois », à partir de cet exercice. */
  onPilot: (exerciseId: string | null) => void;
  onFinish: () => void;
  onCancel: () => void;
  onAddExercise: () => void;
  onOpenCatalog?: () => void;
  onOpenHistory?: () => void;
  onOpenStats: (exercise: ActiveExercise) => void;
  /** Aller ailleurs dans l'app : la séance reste ouverte. */
  onLeave: () => void;
}) {
  useBodyScrollLock();
  const today = useLocalToday();
  const reorder = useReorderActiveExercises();
  const [currentId, setCurrentId] = useState(startAt);
  /** Un exercice fini qu'on relit, en plus de celui en cours. */
  const [reviewedId, setReviewedId] = useState<string | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  /** L'ordre sous le doigt, tant que l'enregistrement n'a pas répondu. */
  const [dragged, setDragged] = useState<string[] | null>(null);

  const byId = new Map(workout.exercises.map((exercise) => [exercise.id, exercise]));
  const ids = (dragged ?? []).filter((id) => byId.has(id));
  const exercises =
    dragged && ids.length === byId.size ? ids.map((id) => byId.get(id)!) : workout.exercises;
  const { done, total } = sessionProgress(exercises);
  const step = nextStep(exercises, currentId);
  const goal = useSessionGoal(workout.name, workout.exercises);
  const pastOf = (exercise: ActiveExercise) => (history ? pastPerformances(history, exercise) : []);
  const menuExercise = menu?.of === "exercise" ? byId.get(menu.id) : undefined;
  const menuIndex = menuExercise ? exercises.indexOf(menuExercise) : -1;

  const save = (order: string[]) => {
    setDragged(order);
    reorder.mutate(order, { onSettled: () => setDragged(null) });
  };
  const move = (id: string, by: 1 | -1) => {
    const order = exercises.map((exercise) => exercise.id);
    const from = order.indexOf(id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    save(order);
  };

  const open = (exercise: ActiveExercise) => {
    if (exercise.exercise_sets.some((set) => !set.completed)) {
      setCurrentId(exercise.id);
      setReviewedId(null);
    } else setReviewedId((id) => (id === exercise.id ? null : exercise.id));
  };

  return (
    <Portal>
      <section
        aria-label={`Séance ${workout.name}`}
        className="fixed inset-0 z-40 overflow-hidden bg-background text-foreground"
        // Un clic traverse les portails React : il ne doit jamais agir sur l'écran du dessous.
        onClick={(event) => event.stopPropagation()}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-gradient-glow"
        />
        <motion.div
          layoutScroll
          className="relative h-full overflow-y-auto overscroll-contain"
          style={{
            paddingTop: "max(1rem, calc(env(safe-area-inset-top) + 0.375rem))",
            paddingBottom: "calc(7rem + env(safe-area-inset-bottom))",
          }}
        >
          <div className="mx-auto w-full max-w-[430px]">
            <header className="flex items-start justify-between gap-3 px-5">
              <div className="min-w-0">
                <h1
                  className={cn(
                    "font-card font-extrabold",
                    workout.name.length <= 16 ? "text-[40px]" : "text-[32px]",
                    "leading-none",
                  )}
                >
                  {workout.name}
                </h1>
                <p className="mt-1.5 text-[14px] leading-[18px] text-[#c3c3cf]">
                  <b className="text-foreground">
                    {total === 0
                      ? "Aucun exercice pour l'instant"
                      : done === 0
                        ? `${total} série${total > 1 ? "s" : ""}`
                        : `${done} série${done > 1 ? "s" : ""} sur ${total}`}
                  </b>
                  {goal?.beaten ? (
                    <span className="text-primary-glow">, mieux que la dernière fois</span>
                  ) : (
                    <ExpectedEnd workout={workout} done={done} total={total} past={past} />
                  )}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  aria-label="Aller sur l'accueil, la séance reste ouverte"
                  onClick={onLeave}
                  className={ROUND}
                >
                  <ChevronDown aria-hidden className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  aria-label="Menu séance"
                  onClick={() => setMenu({ of: "session" })}
                  className={ROUND}
                >
                  <MoreHorizontal aria-hidden className="h-5 w-5" />
                </button>
              </div>
            </header>

            <SetsBar exercises={exercises} />

            <Reorder.Group
              as="ul"
              axis="y"
              values={exercises.map((exercise) => exercise.id)}
              onReorder={setDragged}
              className="mt-3 px-4"
            >
              {exercises.map((exercise, index) => {
                const isCurrent = exercise.id === step?.exercise.id;
                const sets = setsInOrder(exercise.exercise_sets);
                const isDone = isFinished(exercise);
                const before = pastOf(exercise);
                const last = before[0] ?? null;
                const image = imageOf(exercise);
                return (
                  <ProgramItem
                    key={exercise.id}
                    id={exercise.id}
                    isCurrent={isCurrent}
                    isDone={isDone}
                    rail={{
                      startsHere: index === 0,
                      isReached: index > 0 && isFinished(exercises[index - 1]),
                    }}
                    onDrop={() => dragged && save(dragged)}
                    handle={
                      isCurrent || isDone
                        ? null
                        : {
                            label: `Déplacer : ${exercise.name}`,
                            onMove: (by) => move(exercise.id, by),
                          }
                    }
                    card={
                      (isCurrent || exercise.id === reviewedId) && (
                        <ProgramCard
                          exercise={exercise}
                          image={image}
                          last={last}
                          mark={history && markLine(sets, last, today)}
                          proposed={proposedSets(exercise, before)}
                          currentSetId={isCurrent ? step.set.id : null}
                          isLastSet={done + 1 >= total}
                          showsHint={isCurrent && done === 0}
                          onValidated={() => {
                            setCurrentId(exercise.id);
                            setReviewedId(null);
                          }}
                          onFold={isCurrent ? null : () => setReviewedId(null)}
                          onMenu={() => setMenu({ of: "exercise", id: exercise.id })}
                          onOpenStats={() => onOpenStats(exercise)}
                        />
                      )
                    }
                  >
                    <button
                      type="button"
                      onClick={() => open(exercise)}
                      className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 py-1 text-left"
                    >
                      <span className="relative flex w-12 shrink-0 justify-center">
                        {isDone ? (
                          <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-primary-bright text-[#191204] ring-4 ring-background">
                            <Check aria-label="Fait" className="h-4 w-4" strokeWidth={4} />
                          </span>
                        ) : (
                          <span
                            className={cn(
                              "h-[15px] w-[15px] rounded-full ring-4 ring-background",
                              sets.some((set) => set.completed) ? "bg-[#a5811d]" : "bg-[#34333d]",
                            )}
                          />
                        )}
                      </span>
                      <ExercisePicture
                        image={image}
                        className={cn("h-[46px] w-[46px] rounded-[13px]", isDone && "opacity-60")}
                      />
                      <span className={cn("min-w-0 flex-1", isDone && "opacity-75")}>
                        <span className="line-clamp-2 text-[15.5px] font-bold leading-[1.15]">
                          {exercise.name}
                        </span>
                        <span className="text-[13px] text-[#a9a9b8]">
                          {isDone
                            ? `${sets.length} série${sets.length > 1 ? "s" : ""}`
                            : remainingLine(sets)}
                        </span>
                      </span>
                      {isDone && (
                        <span className="shrink-0 pr-1 font-card text-[21px] font-extrabold text-primary-glow">
                          {bestLine(sets)}
                        </span>
                      )}
                    </button>
                  </ProgramItem>
                );
              })}
            </Reorder.Group>

            <div className="relative px-4">
              {exercises.length > 0 && (
                <span
                  aria-hidden
                  className={cn(RAIL, "left-[38.5px] top-0 h-1/2 bg-white/[0.12]")}
                />
              )}
              <button
                type="button"
                onClick={onAddExercise}
                className="relative flex min-h-[48px] w-full items-center gap-3 text-left text-[14.5px] font-semibold text-primary-glow"
              >
                <span className="flex w-12 shrink-0 justify-center">
                  <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-[#2a2210] ring-4 ring-background">
                    <Plus aria-hidden className="h-4 w-4" strokeWidth={3} />
                  </span>
                </span>
                Ajouter un exercice
              </button>
            </div>
          </div>
        </motion.div>

        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 bg-[linear-gradient(to_top,var(--background)_68%,transparent)] pt-10"
          style={{ paddingBottom: "max(1rem, calc(env(safe-area-inset-bottom) + 0.25rem))" }}
        >
          <div className="pointer-events-auto mx-auto flex w-full max-w-[430px] gap-2.5 px-4">
            {(step || total === 0) && (
              <button
                type="button"
                onClick={onFinish}
                disabled={busy}
                className="h-[58px] w-[92px] rounded-[20px] bg-[#1f1e27] text-[16px] font-semibold active:scale-[0.98] disabled:opacity-50"
              >
                Finir
              </button>
            )}
            <button
              type="button"
              onClick={
                step ? () => onPilot(step.exercise.id) : total > 0 ? onFinish : onAddExercise
              }
              disabled={busy}
              className="h-[58px] flex-1 rounded-[20px] bg-primary-bright px-4 font-card text-[23px] font-extrabold text-[#191204] active:scale-[0.98] disabled:opacity-50"
            >
              {step
                ? `${step.setIndex > 0 ? "Reprendre" : "Faire"} la série ${step.setIndex + 1}`
                : total > 0
                  ? "Finir la séance"
                  : "Ajouter un exercice"}
            </button>
          </div>
        </div>
      </section>

      <SessionMenu
        open={menu?.of === "session"}
        workout={workout}
        goal={goal}
        busy={busy}
        onClose={() => setMenu(null)}
        onOpenCatalog={onOpenCatalog}
        onOpenHistory={onOpenHistory}
        onCancel={onCancel}
      />
      <ExerciseMenu
        subject={
          menuExercise
            ? {
                exercise: menuExercise,
                last: pastOf(menuExercise)[0] ?? null,
                record: records.get(identityKey(menuExercise)) ?? null,
                isFirst: menuIndex === 0,
                isLast: menuIndex === exercises.length - 1,
              }
            : null
        }
        onMove={(exercise, by) => move(exercise.id, by)}
        onOpenStats={onOpenStats}
        onClose={() => setMenu(null)}
      />
    </Portal>
  );
}

/** « , fin vers 19 h » : relu toutes les demi-minutes, muet quand rien ne permet de le dire. */
function ExpectedEnd({
  workout,
  done,
  total,
  past,
}: {
  workout: ActiveWorkout;
  done: number;
  total: number;
  past: Parameters<typeof usualPace>[0];
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const end = expectedEnd({
    startedAt: workout.created_at,
    now,
    done,
    total,
    pace: usualPace(past, workout.name),
  });
  return end && `, fin vers ${hourLabel(end)}`;
}

/** Une case par série, groupées par exercice. */
function SetsBar({ exercises }: { exercises: readonly ActiveExercise[] }) {
  const { done, total } = sessionProgress(exercises);
  if (total === 0) return null;
  return (
    <div
      role="progressbar"
      aria-label="Séries faites"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={`${done} sur ${total}`}
      className="mx-5 mt-3.5 flex gap-[3px]"
    >
      {exercises
        .filter((exercise) => exercise.exercise_sets.length > 0)
        .map((exercise) => (
          <span
            key={exercise.id}
            className="flex gap-[2px]"
            style={{ flex: exercise.exercise_sets.length }}
          >
            {setsInOrder(exercise.exercise_sets).map((set) => (
              <span
                key={set.id}
                className={cn(
                  "h-[9px] flex-1 rounded-[3px] transition-colors duration-300",
                  set.completed ? "bg-primary-bright" : "bg-white/[0.14]",
                )}
              />
            ))}
          </span>
        ))}
    </div>
  );
}

/** Une étape du programme : sa ligne, ou sa carte quand elle est dépliée. */
function ProgramItem({
  id,
  isCurrent,
  isDone,
  rail,
  handle,
  card,
  onDrop,
  children,
}: {
  id: string;
  isCurrent: boolean;
  isDone: boolean;
  /** Le fil commence ici, ou arrive d'un exercice fini. */
  rail: { startsHere: boolean; isReached: boolean };
  /** `null` : cet exercice ne se déplace pas à la main (il est fait, ou en cours). */
  handle: { label: string; onMove: (by: 1 | -1) => void } | null;
  card: ReactNode;
  onDrop: () => void;
  children: ReactNode;
}) {
  const controls = useDragControls();
  const itemRef = useRef<HTMLLIElement>(null);
  // La série suivante est parfois plus bas que l'écran : l'exercice en cours se montre.
  useEffect(() => {
    if (isCurrent) itemRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [isCurrent]);
  return (
    <Reorder.Item
      as="li"
      ref={itemRef}
      value={id}
      layout="position"
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      whileDrag={{ scale: 1.02, backgroundColor: "#1b1a23" }}
      className="relative scroll-mb-32 scroll-mt-24 rounded-2xl"
    >
      {!rail.startsHere && (
        <span
          aria-hidden
          className={cn(
            RAIL,
            "top-0 h-1/2",
            rail.isReached ? "bg-primary-bright" : "bg-white/[0.12]",
          )}
        />
      )}
      <span
        aria-hidden
        className={cn(RAIL, "bottom-0 h-1/2", isDone ? "bg-primary-bright" : "bg-white/[0.12]")}
      />
      {card ? (
        <div className="relative py-1.5">{card}</div>
      ) : (
        <div className="relative flex items-center">
          {children}
          {handle && (
            <button
              type="button"
              aria-label={handle.label}
              onPointerDown={(event) => controls.start(event)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                event.preventDefault();
                handle.onMove(event.key === "ArrowUp" ? -1 : 1);
              }}
              className="-mr-2 flex h-12 w-11 shrink-0 cursor-grab touch-none items-center justify-center text-white/30 active:cursor-grabbing"
            >
              <GripVertical aria-hidden className="h-5 w-5" />
            </button>
          )}
        </div>
      )}
    </Reorder.Item>
  );
}
