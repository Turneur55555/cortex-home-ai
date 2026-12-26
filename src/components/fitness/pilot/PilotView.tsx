import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Portal } from "@/components/Portal";
import { ExercisePickerSheet } from "@/components/fitness/ExercisePickerSheet";
import type { ExercisePicture } from "@/components/fitness/pilot/ExerciseStage";
import { NumberPad } from "@/components/fitness/pilot/NumberPad";
import { PilotCamera } from "@/components/fitness/pilot/PilotCamera";
import { PilotDone } from "@/components/fitness/pilot/PilotDone";
import { PilotHold } from "@/components/fitness/pilot/PilotHold";
import { PilotOverview } from "@/components/fitness/pilot/PilotOverview";
import { PilotRest, RestSettings } from "@/components/fitness/pilot/PilotRest";
import { PilotSet } from "@/components/fitness/pilot/PilotSet";
import { PilotSuggestions } from "@/components/fitness/pilot/PilotSuggestions";
import { SessionProfile } from "@/components/fitness/pilot/SessionProfile";
import {
  useAddExerciseSet,
  useUpdateExerciseSet,
  type ActiveExercise,
  type ActiveWorkout,
} from "@/hooks/use-fitness";
import { canFilm, useBodyCamera } from "@/hooks/useBodyCamera";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useExerciseSuggestions } from "@/hooks/useExerciseSuggestions";
import { useLocalToday } from "@/hooks/useLocalToday";
import { restTimer, useRestTimer } from "@/hooks/useRestTimer";
import { movementOf } from "@/lib/fitness/camera/movements";
import type { PerformedSet } from "@/lib/fitness/doneSession";
import { normalize } from "@/lib/fitness/exerciseCatalog";
import {
  coachLine,
  describeLoad,
  describeSet,
  formatWeight,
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
import { identityKey, type RecentExercise } from "@/lib/fitness/recentExercises";
import { pastPerformances, type ExerciseHistory } from "@/lib/fitness/startingSets";
import {
  effortChange,
  effortOf,
  heldFor,
  heldSeconds,
  isTimedSet,
  type Effort,
} from "@/lib/fitness/timedSets";
import { vibrate } from "@/lib/haptics";
import { primeRestChime } from "@/lib/pwa/restChime";
import { cn } from "@/lib/utils";

type EffortField = "reps" | "time";
type OpenSheet =
  | "overview"
  | "rest"
  | "weight"
  | EffortField
  | `done-${EffortField}`
  | "suggestions"
  | "all-exercises";

/** Le pavé d'une série : celui de ses secondes si elle se fait au temps. */
const fieldOf = (timed: boolean): EffortField => (timed ? "time" : "reps");
const typedEffort = (field: EffortField, value: number): Effort =>
  field === "time" ? heldFor(value) : { reps: value };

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
 * les répétitions vraiment faites, puis repart à la fin du temps), la fin. Une série au temps en
 * ajoute un quatrième, son chrono. La règle (quelle série,
 * quoi proposer, quoi en dire) vit dans `lib/fitness/pilot.ts`. Chaque geste écrit dans les mêmes
 * séries que la vue en liste, par les mêmes mutations : on passe de l'une à l'autre sans rien
 * perdre, et une séance interrompue reprend à la série où elle en était.
 *
 * La caméra (`PilotCamera`) prend la place de la série quand le joueur la demande, pour cet exercice
 * et lui seul : elle s'éteint d'elle-même dès qu'il en change, et ne se rallume que d'un toucher.
 */
export function PilotView({
  workout,
  history,
  bodyweightKg,
  pictures,
  openBlocks,
  busy,
  covered,
  recentExercises,
  onFinish,
  onClose,
  onAddExercise,
  onAddNamed,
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
  recentExercises: RecentExercise[];
  onFinish: () => void;
  onClose: (durationMinutes: number) => void;
  onAddExercise: () => void;
  /** Ajoute cet exercice à la séance ; rejette si l'ajout a échoué. */
  onAddNamed: (name: string) => Promise<unknown>;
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
  // L'effort prévu quand la série a été validée : les quatre choix ne bougent plus.
  const [planned, setPlanned] = useState<{ setId: string; effort: Effort } | null>(null);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  /** La série dont le chrono tourne. */
  const [holding, setHolding] = useState<string | null>(null);
  // L'exercice pour lequel le joueur a allumé la caméra.
  const [filmedId, setFilmedId] = useState<string | null>(null);
  // Un exercice reconnu et choisi, pas encore arrivé dans la séance.
  const [awaitedName, setAwaitedName] = useState<string | null>(null);
  const suggestions = useExerciseSuggestions();

  const { exercises } = workout;
  const { done, total } = sessionProgress(exercises);
  const step = nextStep(exercises, currentId);
  const rested = clock.isActive && step ? lastDoneStep(exercises, clock.exerciseId) : null;
  const answered =
    rested ??
    lastDoneStep(exercises, currentId) ??
    lastDoneStep(exercises, exercises[exercises.length - 1]?.id ?? null);
  const phase = !step ? "done" : rested ? "rest" : holding === step.set.id ? "hold" : "set";
  const settled = useSettled(`${phase}:${step?.set.id ?? ""}`);

  // Fin du repos, ou plus rien à faire : le minuteur s'efface et l'écran suivant prend la place.
  const isOver = clock.isActive && (clock.finished || step === null);
  useEffect(() => {
    if (isOver) restTimer.stop();
  }, [isOver]);

  // Les images de la séance se chargent d'avance : la suivante est là quand le repos finit.
  useEffect(() => {
    for (const { url, drawing } of pictures.values()) {
      const image = new Image();
      if (drawing) image.crossOrigin = "anonymous";
      image.src = url;
    }
  }, [pictures]);

  const describe = (target: PilotStep<ActiveExercise>) => {
    const past = history ? pastPerformances(history, target.exercise) : [];
    const draft = drafts[target.set.id] ?? proposedValues(target, past);
    const timed = isTimedSet(draft, target.exercise.name);
    const last = past[0] ?? null;
    const lastSet = last?.sets[Math.min(target.setIndex, last.sets.length - 1)] ?? null;
    const coach = history
      ? coachLine({
          draft,
          past,
          today: target.exercise.exercise_sets.filter((set) => set.completed),
          timed,
        })
      : null;
    const beats = (field: keyof PerformedSet) =>
      coach?.tone === "beaten" && lastSet !== null && (draft[field] ?? 0) > (lastSet[field] ?? 0);
    const seen = last && lastSet ? describeSet(lastSet) : null;
    return {
      draft,
      timed,
      coach,
      better: { weight: beats("weight"), effort: beats(timed ? "duration_seconds" : "reps") },
      isBodyweight: past.some(({ sets }) => sets.some((set) => set.weight === 0)),
      subtitle: [
        `Série ${target.setIndex + 1} sur ${target.exercise.exercise_sets.length}.`,
        ...(last && seen ? [`${whenLabel(last.date, today)} : ${seen}`] : []),
      ].join(" "),
    };
  };
  const view = step ? describe(step) : null;

  // Une série au temps ne se compte pas : la caméra n'y a rien à faire.
  const movement = step && !view?.timed ? movementOf(step.exercise.name) : null;
  const isFilming = movement !== null && step?.exercise.id === filmedId;
  if (filmedId !== null && !isFilming) setFilmedId(null);
  const turnCameraOff = (reason: string | null) => {
    setFilmedId(null);
    if (reason) toast(reason);
  };
  const camera = useBodyCamera(isFilming, turnCameraOff);

  const openExercise = (name: string) =>
    exercises.find(
      (e) => normalize(e.name) === normalize(name) && e.exercise_sets.some((s) => !s.completed),
    );
  const arrived = awaitedName === null ? undefined : openExercise(awaitedName);
  if (arrived) {
    setAwaitedName(null);
    setCurrentId(arrived.id);
    if (isFilming) setFilmedId(arrived.id);
  }

  const setDraft = (setId: string, draft: PerformedSet) =>
    setDrafts((all) => ({ ...all, [setId]: draft }));

  /** `measured` : l'effort vu par le chrono ou la caméra, à la place de celui qui était prévu. */
  const validate = (measured?: Effort) => {
    if (!step || !view) return;
    const { exercise, set } = step;
    const { weight } = view.draft;
    const intended = effortOf(view.draft);
    const effort = measured ?? intended;
    // Une série sans chiffre ne veut rien dire : on le demande, on ne l'invente pas.
    if (effort.reps === null) return setSheet(fieldOf(view.timed));
    if (weight === null) return setSheet("weight");
    updateSet.mutate({
      id: set.id,
      completed: true,
      ...effortChange(set, effort),
      ...(weight !== set.weight && { weight }),
    });
    // Un compte de la caméra se corrige à une répétition près : les quatre choix l'entourent.
    const isCounted = measured !== undefined && heldSeconds(measured) === null;
    setPlanned({ setId: set.id, effort: isCounted || intended.reps === null ? effort : intended });
    setCurrentId(exercise.id);
    vibrate(50);
    if (done + 1 < total) {
      restTimer.startForExercise(exercise.id, undefined, identityKey(exercise));
    }
  };

  const launch = () => {
    if (!step || !view) return;
    if (view.draft.weight === null) return setSheet("weight");
    // Le seul geste avant que ça sonne : iOS n'autorise le son qu'à partir d'ici.
    primeRestChime();
    setHolding(step.set.id);
  };

  const undo = () => {
    if (!answered) return;
    const { exercise, set } = answered;
    restTimer.stop();
    setCurrentId(exercise.id);
    // La série revient telle qu'elle a été validée, corrections comprises.
    setDraft(set.id, { ...effortOf(set), weight: set.weight });
    updateSet.mutate({ id: set.id, completed: false });
  };

  const correctEffort = (effort: Effort) => {
    if (answered) updateSet.mutate({ id: answered.set.id, ...effortChange(answered.set, effort) });
  };

  const identify = (strip: string) => {
    const practised = [...exercises, ...recentExercises].map(({ name }) => name);
    suggestions.mutate({ strip, practised });
    setSheet("suggestions");
  };

  /** L'exercice reconnu : s'il est au programme on y va, sinon il s'ajoute à la séance. */
  const switchTo = (name: string) => {
    setSheet(null);
    setAwaitedName(name);
    if (!openExercise(name)) onAddNamed(name).catch(() => setAwaitedName(null));
  };

  const addOneSet = (exercise: ActiveExercise) => {
    const [last] = setsInOrder(exercise.exercise_sets).slice(-1);
    addSet.mutate({
      exerciseId: exercise.id,
      setNumber: (last?.set_number ?? 0) + 1,
      ...effortOf(last ?? { reps: null }),
      weight: last?.weight ?? null,
    });
    setCurrentId(exercise.id);
    setSheet(null);
  };

  const doneEffort = answered && answered.set.reps !== null ? effortOf(answered.set) : null;
  const question = doneEffort && {
    planned: planned?.setId === answered?.set.id ? planned!.effort : doneEffort,
    done: doneEffort,
  };
  const askOther = () => setSheet(`done-${fieldOf(heldSeconds(doneEffort) !== null)}`);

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
          {phase === "set" && step && view && isFilming && (
            <PilotCamera
              key={step.set.id}
              camera={camera}
              movement={movement}
              name={step.exercise.name}
              subtitle={[
                `Série ${step.setIndex + 1} sur ${step.exercise.exercise_sets.length}`,
                ...(view.draft.weight ? [`${formatWeight(view.draft.weight)} kg`] : []),
              ].join(" · ")}
              planned={view.draft.reps}
              onEnd={(counted) => {
                // Une feuille est ouverte : rien ne se valide dans le dos du joueur.
                if (sheet === null && !covered)
                  validate(counted === null ? undefined : { reps: counted });
              }}
              onTurnOff={turnCameraOff}
              onIdentify={identify}
            />
          )}

          {phase === "set" && step && view && !isFilming && (
            <PilotSet
              position={`Exercice ${step.exerciseIndex + 1} sur ${exercises.length}`}
              name={step.exercise.name}
              subtitle={view.subtitle}
              coach={view.coach}
              draft={view.draft}
              timed={view.timed}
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
              onStart={launch}
              onValidate={() => validate()}
              onOverview={() => setSheet("overview")}
              onFinish={onFinish}
              onOpenStats={() => onOpenStats(step.exercise)}
              onCamera={
                movement && canFilm()
                  ? () => {
                      // Le seul moment où iOS accepte de préparer le son des répétitions.
                      primeRestChime();
                      setFilmedId(step.exercise.id);
                    }
                  : null
              }
            />
          )}

          {phase === "hold" && step && view && (
            <PilotHold
              name={step.exercise.name}
              load={describeLoad([view.draft])}
              target={heldSeconds(view.draft)}
              onDone={(seconds) => {
                setHolding(null);
                validate(heldFor(seconds));
              }}
              onCancel={() => setHolding(null)}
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
              onEffort={correctEffort}
              onOtherEffort={askOther}
              onUndo={undo}
              onOverview={() => setSheet("overview")}
              onSettings={() => setSheet("rest")}
              onCameraOff={isFilming ? () => turnCameraOff(null) : null}
            />
          )}

          {phase === "done" && (
            <PilotDone
              workout={workout}
              sets={done}
              effort={question}
              autoClose={
                isPlannedSession(exercises) && openBlocks === 0 && sheet === null && !covered
              }
              note={
                openBlocks > 0
                  ? `Il te reste ${openBlocks} bloc${openBlocks > 1 ? "s" : ""}, dans la vue en liste.`
                  : null
              }
              busy={busy}
              onEffort={correctEffort}
              onOtherEffort={askOther}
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
      {sheet === "suggestions" && (
        <PilotSuggestions
          search={suggestions}
          onRetry={() => suggestions.variables && suggestions.mutate(suggestions.variables)}
          onPick={switchTo}
          onBrowse={() => setSheet("all-exercises")}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "all-exercises" && (
        <ExercisePickerSheet
          recentExercises={recentExercises}
          onSelect={({ name }) => switchTo(name)}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "rest" && <RestSettings clock={clock} onClose={() => setSheet(null)} />}
      {sheet === "weight" && step && view && (
        <NumberPad
          field="weight"
          value={view.draft.weight}
          onSubmit={(weight) => {
            setDraft(step.set.id, { ...view.draft, weight });
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {(sheet === "reps" || sheet === "time") && step && view && (
        <EffortPad
          field={sheet}
          effort={view.draft}
          onField={setSheet}
          onSubmit={(effort) => {
            setDraft(step.set.id, { weight: view.draft.weight, ...effort });
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {(sheet === "done-reps" || sheet === "done-time") && doneEffort && (
        <EffortPad
          field={sheet === "done-time" ? "time" : "reps"}
          effort={doneEffort}
          onField={(field) => setSheet(`done-${field}`)}
          onSubmit={(effort) => {
            correctEffort(effort);
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </Portal>
  );
}

/** Le pavé des répétitions ou du temps : l'un s'échange contre l'autre d'un toucher. */
function EffortPad({
  field,
  effort,
  onField,
  onSubmit,
  onClose,
}: {
  field: EffortField;
  effort: Effort;
  onField: (field: EffortField) => void;
  onSubmit: (effort: Effort) => void;
  onClose: () => void;
}) {
  const seconds = heldSeconds(effort);
  return (
    <NumberPad
      key={field}
      field={field}
      // Une série au temps compte pour une répétition : ce « 1 » n'est pas à proposer.
      value={field === "time" ? seconds : seconds === null ? effort.reps : null}
      onField={onField}
      onSubmit={(value) => onSubmit(typedEffort(field, value))}
      onClose={onClose}
    />
  );
}
