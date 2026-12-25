import { useEffect, useState } from "react";
import { Portal } from "@/components/Portal";
import type { ExercisePicture } from "@/components/fitness/pilot/ExerciseStage";
import { NumberPad } from "@/components/fitness/pilot/NumberPad";
import { PilotDone } from "@/components/fitness/pilot/PilotDone";
import { PilotOverview } from "@/components/fitness/pilot/PilotOverview";
import { PilotRest, RestSettings } from "@/components/fitness/pilot/PilotRest";
import { PilotSet } from "@/components/fitness/pilot/PilotSet";
import { SessionProfile } from "@/components/fitness/pilot/SessionProfile";
import {
  useAddExerciseSet,
  useUpdateExerciseSet,
  type ActiveExercise,
  type ActiveWorkout,
} from "@/hooks/use-fitness";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useLocalToday } from "@/hooks/useLocalToday";
import { restTimer, useRestTimer } from "@/hooks/useRestTimer";
import type { PerformedSet } from "@/lib/fitness/doneSession";
import {
  coachLine,
  describeLoad,
  describeSet,
  isPlannedSession,
  lastDoneStep,
  nextStep,
  proposedValues,
  sessionProgress,
  setProfile,
  setsInOrder,
  whenLabel,
  type PilotStep,
} from "@/lib/fitness/pilot";
import { identityKey } from "@/lib/fitness/recentExercises";
import { pastPerformances, type ExerciseHistory } from "@/lib/fitness/startingSets";
import { vibrate } from "@/lib/haptics";
import { cn } from "@/lib/utils";

type OpenSheet = "overview" | "rest" | "weight" | "reps" | "done-reps";

/**
 * Un écran vient d'en remplacer un autre : le doigt qui tapait encore ne déclenche rien.
 * « Série faite » et « Je repars » sont au même endroit, un double toucher sautait le repos.
 */
function useSettled(key: string): boolean {
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setSettled(key), 500);
    return () => clearTimeout(id);
  }, [key]);
  return settled === key;
}

/**
 * LE PILOTE : une série à la fois, en plein écran, par-dessus toute l'app.
 *
 * Trois écrans qui s'enchaînent seuls : la série (deux chiffres, un bouton), le repos (qui demande
 * les répétitions vraiment faites, puis repart à la fin du temps), la fin. La règle (quelle série,
 * quoi proposer, quoi en dire) vit dans `lib/fitness/pilot.ts`. Chaque geste écrit dans les mêmes
 * séries que la vue en liste, par les mêmes mutations : on passe de l'une à l'autre sans rien
 * perdre, et une séance interrompue reprend à la série où elle en était.
 */
export function PilotView({
  workout,
  history,
  bodyweightKg,
  pictures,
  openBlocks,
  busy,
  covered,
  onFinish,
  onClose,
  onAddExercise,
  onOpenStats,
  onReduce,
}: {
  workout: ActiveWorkout;
  /** Les séances passées ; `null` tant qu'elles ne sont pas lues. */
  history: ExerciseHistory | null;
  bodyweightKg: number;
  /** Par id d'exercice. */
  pictures: ReadonlyMap<string, ExercisePicture>;
  /** Blocs (course, HYROX…) pas encore validés : ils se font dans la vue en liste. */
  openBlocks: number;
  /** Une clôture est en vol. */
  busy: boolean;
  /** Une feuille de l'écran parent est ouverte par-dessus. */
  covered: boolean;
  onFinish: () => void;
  onClose: (durationMinutes: number) => void;
  onAddExercise: () => void;
  onOpenStats: (exercise: ActiveExercise) => void;
  onReduce: () => void;
}) {
  useBodyScrollLock();
  const clock = useRestTimer();
  const today = useLocalToday();
  const updateSet = useUpdateExerciseSet();
  const addSet = useAddExerciseSet();
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, PerformedSet>>({});
  // Les répétitions prévues quand la série a été validée : les quatre choix ne bougent plus.
  const [planned, setPlanned] = useState<{ setId: string; reps: number } | null>(null);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);

  const { exercises } = workout;
  const { done, total } = sessionProgress(exercises);
  const step = nextStep(exercises, currentId);
  const rested = clock.isActive && step ? lastDoneStep(exercises, clock.exerciseId) : null;
  const answered =
    rested ??
    lastDoneStep(exercises, currentId) ??
    lastDoneStep(exercises, exercises[exercises.length - 1]?.id ?? null);
  const phase = !step ? "done" : rested ? "rest" : "set";
  const settled = useSettled(`${phase}:${step?.set.id ?? ""}`);

  // Fin du repos, ou plus rien à faire : le minuteur s'efface et l'écran suivant prend la place.
  const isOver = clock.isActive && (clock.finished || step === null);
  useEffect(() => {
    if (isOver) restTimer.stop();
  }, [isOver]);

  // Les images de la séance se chargent d'avance : la suivante est là quand le repos finit.
  useEffect(() => {
    for (const { url } of pictures.values()) new Image().src = url;
  }, [pictures]);

  const describe = (target: PilotStep<ActiveExercise>) => {
    const past = history ? pastPerformances(history, target.exercise) : [];
    const draft = drafts[target.set.id] ?? proposedValues(target, past);
    const last = past[0] ?? null;
    const lastSet = last?.sets[Math.min(target.setIndex, last.sets.length - 1)] ?? null;
    const coach = history
      ? coachLine({
          draft,
          past,
          today: target.exercise.exercise_sets.filter((set) => set.completed),
        })
      : null;
    const beats = (field: keyof PerformedSet) =>
      coach?.tone === "beaten" && lastSet !== null && (draft[field] ?? 0) > (lastSet[field] ?? 0);
    const seen = last && lastSet ? describeSet(lastSet) : null;
    return {
      draft,
      coach,
      better: { weight: beats("weight"), reps: beats("reps") },
      isBodyweight: past.some(({ sets }) => sets.some((set) => set.weight === 0)),
      subtitle: [
        `Série ${target.setIndex + 1} sur ${target.exercise.exercise_sets.length}.`,
        ...(last && seen ? [`${whenLabel(last.date, today)} : ${seen}`] : []),
      ].join(" "),
    };
  };
  const view = step ? describe(step) : null;

  const setDraft = (setId: string, draft: PerformedSet) =>
    setDrafts((all) => ({ ...all, [setId]: draft }));

  const validate = () => {
    if (!step || !view) return;
    const { exercise, set } = step;
    const { reps, weight } = view.draft;
    // Une série sans chiffre ne veut rien dire : on le demande, on ne l'invente pas.
    if (reps === null) return setSheet("reps");
    if (weight === null) return setSheet("weight");
    updateSet.mutate({
      id: set.id,
      completed: true,
      ...(reps !== set.reps && { reps }),
      ...(weight !== set.weight && { weight }),
    });
    setPlanned({ setId: set.id, reps });
    setCurrentId(exercise.id);
    vibrate(50);
    if (done + 1 < total) {
      restTimer.startForExercise(exercise.id, undefined, identityKey(exercise));
    }
  };

  const undo = () => {
    if (!answered) return;
    const { exercise, set } = answered;
    restTimer.stop();
    setCurrentId(exercise.id);
    // La série revient telle qu'elle a été validée, corrections comprises.
    setDraft(set.id, { reps: set.reps, weight: set.weight });
    updateSet.mutate({ id: set.id, completed: false });
  };

  const correctReps = (reps: number) => {
    if (answered) updateSet.mutate({ id: answered.set.id, reps });
  };

  const addOneSet = (exercise: ActiveExercise) => {
    const [last] = setsInOrder(exercise.exercise_sets).slice(-1);
    addSet.mutate({
      exerciseId: exercise.id,
      setNumber: (last?.set_number ?? 0) + 1,
      reps: last?.reps ?? null,
      weight: last?.weight ?? null,
    });
    setCurrentId(exercise.id);
    setSheet(null);
  };

  const reps = answered?.set.reps ?? null;
  const question =
    answered && reps !== null
      ? { planned: planned?.setId === answered.set.id ? planned.reps : reps, done: reps }
      : null;

  return (
    <Portal>
      <section
        aria-label={`Séance ${workout.name}`}
        className="fixed inset-0 z-40 overflow-hidden overscroll-contain bg-background text-foreground"
      >
        <div
          key={`${phase}:${step?.exercise.id ?? ""}`}
          className={cn(
            // Plus large que le plus grand iPhone (440) : l'or va toujours d'un bord à l'autre.
            "mx-auto h-full w-full max-w-[480px] duration-200 animate-in fade-in",
            !settled && "pointer-events-none",
          )}
        >
          {phase === "set" && step && view && (
            <PilotSet
              position={`Exercice ${step.exerciseIndex + 1} sur ${exercises.length}`}
              name={step.exercise.name}
              subtitle={view.subtitle}
              coach={view.coach}
              draft={view.draft}
              isBodyweight={view.isBodyweight}
              better={view.better}
              picture={pictures.get(step.exercise.id) ?? null}
              profile={
                <SessionProfile
                  className="mt-2.5 h-9 shrink-0"
                  profile={setProfile(
                    exercises.map((e) => ({ sets: setsInOrder(e.exercise_sets) })),
                    bodyweightKg,
                  )}
                  toneOf={(exercise, set) => {
                    const row = setsInOrder(exercises[exercise].exercise_sets)[set];
                    if (row.id === step.set.id) return "bg-foreground";
                    return row.completed ? "bg-primary-bright" : "bg-white/15";
                  }}
                />
              }
              onChange={(draft) => setDraft(step.set.id, draft)}
              onEdit={setSheet}
              onValidate={validate}
              onOverview={() => setSheet("overview")}
              onFinish={onFinish}
              onOpenStats={() => onOpenStats(step.exercise)}
            />
          )}

          {phase === "rest" && step && view && question && (
            <PilotRest
              clock={clock}
              headline={
                step.exercise.id === clock.exerciseId
                  ? `Repos, puis série ${step.setIndex + 1} sur ${step.exercise.exercise_sets.length}`
                  : `Repos, puis exercice ${step.exerciseIndex + 1}`
              }
              planned={question.planned}
              done={question.done}
              next={{ name: step.exercise.name, load: describeLoad([view.draft]) }}
              onReps={correctReps}
              onOtherReps={() => setSheet("done-reps")}
              onUndo={undo}
              onOverview={() => setSheet("overview")}
              onSettings={() => setSheet("rest")}
            />
          )}

          {phase === "done" && (
            <PilotDone
              workout={workout}
              sets={done}
              reps={question}
              autoClose={
                isPlannedSession(exercises) && openBlocks === 0 && sheet === null && !covered
              }
              note={
                openBlocks > 0
                  ? `Il te reste ${openBlocks} bloc${openBlocks > 1 ? "s" : ""}, dans la vue en liste.`
                  : null
              }
              busy={busy}
              onReps={correctReps}
              onOtherReps={() => setSheet("done-reps")}
              onUndo={undo}
              onOverview={() => setSheet("overview")}
              onClose={onClose}
              onReview={onFinish}
              onAddExercise={onAddExercise}
            />
          )}
        </div>
      </section>

      {sheet === "overview" && (
        <PilotOverview
          workout={workout}
          currentId={step?.exercise.id ?? null}
          onJump={(exercise) => {
            setCurrentId(exercise.id);
            setSheet(null);
          }}
          onAddSet={addOneSet}
          onAddExercise={() => {
            setSheet(null);
            onAddExercise();
          }}
          onReduce={onReduce}
          onFinish={() => {
            setSheet(null);
            onFinish();
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "rest" && <RestSettings clock={clock} onClose={() => setSheet(null)} />}
      {(sheet === "weight" || sheet === "reps") && step && view && (
        <NumberPad
          field={sheet}
          value={view.draft[sheet]}
          onSubmit={(value) => {
            setDraft(step.set.id, { ...view.draft, [sheet]: value });
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "done-reps" && (
        <NumberPad
          field="reps"
          value={reps}
          onSubmit={(value) => {
            correctReps(value);
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </Portal>
  );
}
