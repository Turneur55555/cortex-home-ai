import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Trophy } from "lucide-react";
import { toast } from "sonner";
import type { ActiveExercise, ActiveWorkout } from "@/hooks/use-fitness";
import {
  useAddExerciseToActiveWorkout,
  useCancelWorkout,
  useExerciseImageUrls,
  useFinishWorkout,
  useTrainingHistory,
} from "@/hooks/use-fitness";
import { PilotView } from "./pilot/PilotView";
import type { ExercisePicture } from "./pilot/ExerciseStage";
import { ProgramView } from "./program/ProgramView";
import { exerciseAnimation, exerciseThumbnail } from "@/lib/fitness/exerciseLibrary";
import { computePRs } from "@/utils/fitness/exercise-stats";
import { ExercisePickerSheet, type PickedExercise } from "./ExercisePickerSheet";
import { computeRecentExercises, identityKey } from "@/lib/fitness/recentExercises";
import { indexExerciseHistory } from "@/lib/fitness/startingSets";
import { ExerciseSheet } from "./ExerciseSheet";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { useUserExercisePhotos, resolveCustomExerciseMuscles } from "@/hooks/useUserExercisePhotos";
import { useBodyweightKg } from "@/hooks/useBodyTracking";
import { SessionClosureSheet } from "./session/SessionClosureSheet";
import { restTimer } from "@/hooks/useRestTimer";
import { useScreenWakeLock } from "@/hooks/useScreenWakeLock";
import { detectSessionRecord, liveBestByExercise } from "@/lib/fitness/sessionRecord";
import {
  applyClosureDecision,
  closureDecision,
  reviewSessionBeforeClosure,
  type ClosureDecision,
} from "@/lib/fitness/closureReview";

/**
 * LA SÉANCE EN COURS : le Pilote (une série à la fois) ou le programme (toute la séance), au même endroit, et ce
 * qu'ils partagent : la clôture, l'annulation, l'ajout d'un exercice, sa fiche, le record fêté en route.
 */
export function ActiveWorkoutView({
  workout,
  onFinished,
  onOpenCatalog,
  onOpenHistory,
  onLeave,
}: {
  workout: ActiveWorkout;
  /** C2 : remonte le snapshot au parent — la fiche d'analyse IA doit survivre
   *  au démontage de cette vue (déclenché par le refetch post-clôture). */
  onFinished: (finished: ActiveWorkout) => void;
  /** Ouvre le Catalogue d'exercices (bibliothèque de référence) — optionnel,
   *  fourni par SeancesTab pour le rendre accessible même en séance active. */
  onOpenCatalog?: () => void;
  /** Ses séances passées, la séance reste ouverte. */
  onOpenHistory?: () => void;
  /** Aller ailleurs dans l'app, la séance reste ouverte. */
  onLeave: () => void;
}) {
  // Écran allumé pendant toute la séance : sans cela, iPhone verrouillé, le minuteur de repos
  // ne sonne ni ne s'affiche (voir useScreenWakeLock).
  useScreenWakeLock(true);
  const finish = useFinishWorkout();
  const cancel = useCancelWorkout();
  const addExercise = useAddExerciseToActiveWorkout();
  // Tout l'historique : sur les soixante dernières séances, un vieux record passerait pour neuf
  // (INVARIANTS §3.7).
  const { data: allWorkouts } = useTrainingHistory();

  const { data: userPhotos } = useUserExercisePhotos();

  const bodyweightKg = useBodyweightKg();

  // Le Pilote (`pilot/PilotView.tsx`) s'ouvre dès qu'il y a une série à faire ; le programme
  // (`program/ProgramView.tsx`) reste à deux touchers. Pas mémorisé : revenir sur Séances, c'est
  // retrouver sa série. L'exercice en cours suit de l'un à l'autre.
  const [listOpen, setListOpen] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const isPiloting = !listOpen && workout.exercises.some((ex) => ex.exercise_sets.length > 0);

  const [confirmCancel, setConfirmCancel] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  // PRs from history (excluding the active workout itself)
  const stats = useMemo(
    () => computePRs((allWorkouts ?? []).filter((w) => w.id !== workout.id)),
    [allWorkouts, workout.id],
  );

  // ── Record pendant la séance (`lib/fitness/sessionRecord.ts`) : fêté quand la série est validée,
  // jamais à la reprise, jamais avant que l'historique soit chargé (tout paraîtrait « nouveau »).
  const live = useMemo(
    () =>
      liveBestByExercise(
        (workout.exercises ?? []).map((ex) => ({
          key: identityKey(ex),
          name: ex.name,
          sets: ex.exercise_sets ?? [],
        })),
      ),
    [workout.exercises],
  );
  const recordBaseline = useRef<typeof live | null>(null);
  useEffect(() => {
    if (!allWorkouts) return;
    const record = detectSessionRecord(recordBaseline.current, live, stats.prByName);
    recordBaseline.current = live;
    if (!record) return;
    toast.success(`Nouveau record · ${record.name}`, {
      description: `${record.weight.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg`,
      icon: <Trophy className="h-4 w-4 text-warning" />,
    });
  }, [live, allWorkouts, stats]);

  // Fiche détaillée d'un exercice (au tap sur la carte)
  const [statsTarget, setStatsTarget] = useState<{
    key: string;
    name: string;
    imageUrl: string | null;
  } | null>(null);

  const openStats = (ex: ActiveExercise) =>
    setStatsTarget({
      key: identityKey(ex),
      name: ex.name,
      imageUrl: pictures.get(ex.id)?.url ?? null,
    });

  // Image URLs for all exercises in this workout
  const allImagePaths = (workout.exercises ?? []).map((ex) => ex.image_path);
  const { data: imageUrls } = useExerciseImageUrls(allImagePaths);

  // Le mouvement animé, sinon la photo du joueur : une image par exercice.
  const photoOf = useCallback(
    (ex: ActiveExercise) =>
      (ex.image_path ? imageUrls?.get(ex.image_path) : null) ??
      userPhotos?.get(identityKey(ex)) ??
      null,
    [imageUrls, userPhotos],
  );
  const pictures = useMemo(() => {
    const byExercise = new Map<string, ExercisePicture>();
    for (const ex of workout.exercises ?? []) {
      const animation = exerciseAnimation(ex.name);
      const url = animation ?? photoOf(ex);
      if (url) byExercise.set(ex.id, { url, drawing: url === animation });
    }
    return byExercise;
  }, [workout.exercises, photoOf]);
  const history = useMemo(
    () => (allWorkouts ? indexExerciseHistory(allWorkouts) : null),
    [allWorkouts],
  );

  // Recent exercises for picker
  const recentExercises = useMemo(() => computeRecentExercises(allWorkouts), [allWorkouts]);

  const handlePickExercise = async (picked: PickedExercise) => {
    setPickerOpen(false);
    await addExercise.mutateAsync({
      workoutId: workout.id,
      name: picked.name,
    });
  };

  // CHANTIER 9 (B1/B2) — la garde qui compte est INTERNE à la mutation
  // (`runExclusiveSessionClosure`, voir use-fitness.ts) : ces deux drapeaux
  // ne font que refléter le verrou à l'écran, ils ne le remplacent pas.
  const closureBusy = finish.isPending || cancel.isPending;

  // Récap de clôture (`lib/fitness/closureReview.ts`) : « Terminer » ouvre d'abord le récap —
  // séries saisies mais pas cochées, durée confirmable. La clôture part du récap.
  const [closureReviewOpen, setClosureReviewOpen] = useState(false);
  const openClosureReview = () => {
    if (closureBusy) return;
    setClosureReviewOpen(true);
  };

  /** « Finir » : sans aucune série à enregistrer, il n'y a rien à clore. */
  const requestFinish = () => {
    const sets = workout.exercises.flatMap((ex) => ex.exercise_sets);
    // Dans la liste, une série pas cochée est souvent une série oubliée : le récap la propose.
    if (isPiloting ? sets.some((set) => set.completed) : sets.length > 0) openClosureReview();
    else if (!closureBusy) setConfirmCancel(true);
  };

  const handleFinish = async (decision: ClosureDecision, durationMinutes: number | undefined) => {
    if (closureBusy) return;
    // Instantané de fin, décision appliquée : la carte récap et le bilan lisent les séries
    // telles qu'elles viennent d'être enregistrées (comptées cochées, retirées absentes).
    const snapshot = applyClosureDecision(workout, decision);
    try {
      await finish.mutateAsync({
        ...workout,
        closure: { ...decision, durationMinutes },
      });
    } catch {
      // L'échec n'est PAS avalé : `useFinishWorkout.onError` en a déjà
      // affiché le message. On l'attrape uniquement pour ne pas laisser un
      // rejet de promesse sans gestionnaire, et surtout pour ne pas
      // enchaîner sur l'écran de récompense d'une séance non close.
      return;
    }
    setClosureReviewOpen(false);
    restTimer.stop();
    // Analyse muscles des exercices personnalisés en arrière-plan (silent)
    const toResolve = (snapshot.exercises ?? []).map((ex) => ({
      id: ex.id,
      name: ex.name,
      muscle_groups: null as string[] | null,
    }));
    resolveCustomExerciseMuscles(toResolve).catch(() => {});
    // C2 : l'analyse IA est affichée par SeancesTab (survit au démontage).
    onFinished(snapshot);
  };

  const handleCancel = async () => {
    if (closureBusy) return;
    setConfirmCancel(false);
    try {
      await cancel.mutateAsync(workout.id);
      restTimer.stop();
    } catch {
      // Message déjà affiché par `useCancelWorkout.onError` — voir plus haut.
    }
  };

  return (
    <>
      {isPiloting ? (
        <PilotView
          workout={workout}
          history={history}
          bodyweightKg={bodyweightKg}
          pictures={pictures}
          busy={closureBusy}
          covered={closureReviewOpen || confirmCancel || pickerOpen || statsTarget !== null}
          recentExercises={recentExercises}
          startAt={currentId}
          onFinish={requestFinish}
          onClose={(minutes) =>
            void handleFinish(
              closureDecision(reviewSessionBeforeClosure(workout.exercises), null),
              minutes,
            )
          }
          onAddExercise={() => setPickerOpen(true)}
          onAddNamed={(name) => addExercise.mutateAsync({ workoutId: workout.id, name })}
          onOpenStats={openStats}
          onReduce={(exerciseId) => {
            setCurrentId(exerciseId);
            setListOpen(true);
          }}
        />
      ) : (
        <ProgramView
          workout={workout}
          past={allWorkouts ?? []}
          history={history}
          records={stats.prByName}
          imageOf={(ex) => exerciseThumbnail(ex.name, photoOf(ex))}
          startAt={currentId}
          busy={closureBusy}
          onPilot={(exerciseId) => {
            setCurrentId(exerciseId);
            setListOpen(false);
          }}
          onFinish={requestFinish}
          onCancel={() => setConfirmCancel(true)}
          onAddExercise={() => setPickerOpen(true)}
          onOpenCatalog={onOpenCatalog}
          onOpenHistory={onOpenHistory}
          onOpenStats={openStats}
          onLeave={onLeave}
        />
      )}

      {closureReviewOpen && (
        <SessionClosureSheet
          workout={workout}
          busy={closureBusy}
          pendingMeans={isPiloting ? "not-done" : "forgotten"}
          onConfirm={handleFinish}
          onClose={() => setClosureReviewOpen(false)}
        />
      )}

      {/* ── Confirm cancel ── */}
      {confirmCancel && (
        <ConfirmDialog
          title="Annuler la séance ?"
          message="Toutes les données seront perdues. Cette action est irréversible."
          cancelLabel="Garder"
          confirmLabel="Annuler"
          pending={closureBusy}
          onCancel={() => setConfirmCancel(false)}
          onConfirm={handleCancel}
        />
      )}

      {/* Exercise picker */}
      {pickerOpen && (
        <ExercisePickerSheet
          recentExercises={recentExercises}
          onSelect={handlePickExercise}
          onClose={() => setPickerOpen(false)}
        />
      )}

      {/* Fiche détaillée exercice */}
      {statsTarget && (
        <ExerciseSheet
          exerciseName={statsTarget.name}
          imageUrl={statsTarget.imageUrl}
          onClose={() => setStatsTarget(null)}
        />
      )}
    </>
  );
}
