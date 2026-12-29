import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, CheckCircle2, Loader2, MoreVertical, Trophy, XCircle } from "lucide-react";
import { toast } from "sonner";
import type { ActiveExercise, ActiveWorkout } from "@/hooks/use-fitness";
import {
  useAddExerciseToActiveWorkout,
  useCancelWorkout,
  useExerciseImageUrls,
  useFinishWorkout,
  useReorderActiveExercises,
  useWorkouts,
} from "@/hooks/use-fitness";
import type { MuscleId } from "@/lib/fitness/muscleMapping";
import type { MuscleRecovery } from "@/lib/fitness/recovery";
import { WorkoutTimer } from "./WorkoutTimer";
import { PilotView } from "./pilot/PilotView";
import type { ExercisePicture } from "./pilot/ExerciseStage";
import { ActiveExerciseCard } from "./exerciseCard/ActiveExerciseCard";
import { AddExerciseButton } from "./exerciseCard/ExerciseCardPrimitives";
import { exerciseAnimation, exerciseThumbnail } from "@/lib/fitness/exerciseLibrary";
import { computePRs } from "@/utils/fitness/exercise-stats";
import { ExercisePickerSheet, type PickedExercise } from "./ExercisePickerSheet";
import { computeRecentExercises, identityKey } from "@/lib/fitness/recentExercises";
import { indexExerciseHistory } from "@/lib/fitness/startingSets";
import { useLastExerciseSessions } from "@/hooks/useLastExerciseSession";
import { ExerciseSheet } from "./ExerciseSheet";
import { Portal } from "@/components/Portal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { useUserExercisePhotos, resolveCustomExerciseMuscles } from "@/hooks/useUserExercisePhotos";
import { useBodyweightKg } from "@/hooks/useBodyTracking";
import { SessionGoalBar } from "./session/SessionGoalBar";
import { SessionClosureSheet } from "./session/SessionClosureSheet";
import { useScreenWakeLock } from "@/hooks/useScreenWakeLock";
import { detectSessionRecord, liveBestByExercise } from "@/lib/fitness/sessionRecord";
import {
  applyClosureDecision,
  closureDecision,
  reviewSessionBeforeClosure,
  type ClosureDecision,
} from "@/lib/fitness/closureReview";

// ─── Main view ───────────────────────────────────────────────────────────────

export function ActiveWorkoutView({
  workout,
  recoveryMap,
  onFinished,
  onOpenCatalog,
}: {
  workout: ActiveWorkout;
  recoveryMap?: Map<MuscleId, MuscleRecovery>;
  /** C2 : remonte le snapshot au parent — la fiche d'analyse IA doit survivre
   *  au démontage de cette vue (déclenché par le refetch post-clôture). */
  onFinished: (finished: ActiveWorkout) => void;
  /** Ouvre le Catalogue d'exercices (bibliothèque de référence) — optionnel,
   *  fourni par SeancesTab pour le rendre accessible même en séance active. */
  onOpenCatalog?: () => void;
}) {
  // Écran allumé pendant toute la séance : sans cela, iPhone verrouillé, le minuteur de repos
  // ne sonne ni ne s'affiche (voir useScreenWakeLock).
  useScreenWakeLock(true);
  const finish = useFinishWorkout();
  const cancel = useCancelWorkout();
  const addExercise = useAddExerciseToActiveWorkout();
  const reorderExercises = useReorderActiveExercises();
  const { data: allWorkouts } = useWorkouts();

  const { data: userPhotos } = useUserExercisePhotos();

  const bodyweightKg = useBodyweightKg();

  // Le Pilote (`pilot/PilotView.tsx`) prend tout l'écran dès qu'il y a une série à faire ; la vue
  // en liste reste à deux touchers. Pas mémorisé : revenir sur Séances, c'est retrouver sa série.
  const [listOpen, setListOpen] = useState(false);
  const isPiloting =
    !listOpen && (workout.exercises ?? []).some((ex) => ex.exercise_sets.length > 0);

  // Menu "..." — le bandeau a `backdrop-blur-xl` + `overflow-hidden`, ce qui
  // fait de lui le containing block de tout descendant `position: fixed`
  // (spec CSS Filter Effects) : un menu fixed à l'intérieur serait rogné au
  // cadre du bandeau. Portal (voir Portal.tsx) fait sortir le menu de cet
  // arbre ; sa position est mesurée depuis le bouton pour rester ancrée.
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<{ top: number; right: number } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  // CHANTIER 9 (F1) — accessibilité fonctionnelle du menu, sans redesign.
  // Le menu vit dans un Portal : sans rôle ni gestion du focus, un lecteur
  // d'écran ne l'annonce pas et le clavier reste sur le bouton déclencheur,
  // hors de la liste d'actions qui vient de s'ouvrir.
  const menuRef = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback((restoreFocus = true) => {
    setMenuOpen(false);
    if (restoreFocus) menuButtonRef.current?.focus();
  }, []);

  const toggleMenu = () => {
    if (menuOpen) {
      closeMenu();
      return;
    }
    const rect = menuButtonRef.current?.getBoundingClientRect();
    if (rect) {
      setMenuAnchor({ top: rect.bottom + 8, right: window.innerWidth - rect.right });
    }
    setMenuOpen(true);
  };

  // Ouverture : le focus entre dans le menu. Échap : il en ressort et revient
  // sur le bouton, comportement attendu de tout menu contextuel.
  useEffect(() => {
    if (!menuOpen) return;
    menuRef.current?.querySelector<HTMLButtonElement>("[role='menuitem']")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen, closeMenu]);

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

  // Dernières séances de TOUS les exercices (groupé : fin du N+1).
  // Étape 4.5 : identité (exercise_reference_id) transmise en plus du nom,
  // pour une correspondance par id en priorité côté hook.
  const lastSessions = useLastExerciseSessions(
    (workout.exercises ?? []).map((e) => ({
      name: e.name,
      exerciseReferenceId: e.exercise_reference_id,
    })),
    workout.id,
  );

  // Fiche détaillée d'un exercice (au tap sur la carte)
  const [statsTarget, setStatsTarget] = useState<{
    key: string;
    name: string;
    imageUrl: string | null;
  } | null>(null);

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

  /** Réordonnancement par flèches ↑ ↓ — remplace le drag-and-drop (retiré,
   *  peu fiable au tactile). Échange simplement deux positions adjacentes
   *  et réutilise useReorderActiveExercises (même mutation, même colonne
   *  `position`) : aucune nouvelle logique de réordonnancement. */
  const moveExercise = (from: number, to: number) => {
    const list = workout.exercises ?? [];
    if (to < 0 || to >= list.length) return;
    const orderedIds = list.map((ex) => ex.id);
    [orderedIds[from], orderedIds[to]] = [orderedIds[to], orderedIds[from]];
    reorderExercises.mutate(orderedIds);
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

  /** « Finir » depuis le Pilote : sans aucune série faite, il n'y a rien à clore. */
  const requestFinish = () => {
    if (workout.exercises.some((ex) => ex.exercise_sets.some((set) => set.completed))) {
      openClosureReview();
    } else if (!closureBusy) {
      setConfirmCancel(true);
    }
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
    } catch {
      // Message déjà affiché par `useCancelWorkout.onError` — voir plus haut.
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {isPiloting ? (
        <PilotView
          workout={workout}
          history={history}
          bodyweightKg={bodyweightKg}
          pictures={pictures}
          busy={closureBusy}
          covered={closureReviewOpen || confirmCancel || pickerOpen || statsTarget !== null}
          recentExercises={recentExercises}
          onFinish={requestFinish}
          onClose={(minutes) =>
            void handleFinish(
              closureDecision(reviewSessionBeforeClosure(workout.exercises), null),
              minutes,
            )
          }
          onAddExercise={() => setPickerOpen(true)}
          onAddNamed={(name) => addExercise.mutateAsync({ workoutId: workout.id, name })}
          onOpenStats={(ex) =>
            setStatsTarget({
              key: identityKey(ex),
              name: ex.name,
              imageUrl: pictures.get(ex.id)?.url ?? null,
            })
          }
          onReduce={() => setListOpen(true)}
        />
      ) : (
        <>
          {/* ── Bandeau de séance — V2 (2026-07-29) : ~45% plus bas qu'avant.
              Uniquement statut, nom, timer, bouton Terminer, menu — les
              cartes d'exercices doivent commencer beaucoup plus haut. ── */}
          <div className="relative overflow-hidden rounded-2xl border border-white/5 bg-gradient-to-b from-card/95 to-card/70 shadow-[0_6px_24px_-14px_rgba(0,0,0,0.6)] backdrop-blur-xl">
            <div className="relative flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-green-400" />
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-green-400">
                    Séance en cours
                  </span>
                </div>
                <h2 className="mt-0.5 truncate text-[15px] font-bold leading-tight tracking-tight">
                  {workout.name}
                </h2>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <WorkoutTimer createdAt={workout.created_at} />
                <button
                  type="button"
                  onClick={openClosureReview}
                  disabled={closureBusy}
                  className="flex h-8 items-center gap-1.5 rounded-full bg-gradient-primary px-3 text-[12px] font-semibold text-primary-foreground shadow-glow disabled:opacity-50"
                >
                  {finish.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  Terminer
                </button>
                <button
                  ref={menuButtonRef}
                  type="button"
                  onClick={toggleMenu}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-muted-foreground transition-all active:scale-90"
                  aria-label="Menu séance"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
              </div>
            </div>
            {/* C13 — objectif de séance : ne rend rien sans référence (première fois,
                séance libre). */}
            <SessionGoalBar name={workout.name} exercises={workout.exercises ?? []} />
          </div>

          {menuOpen && menuAnchor && (
            <Portal>
              <div className="fixed inset-0 z-40" onClick={() => closeMenu()} />
              <div
                ref={menuRef}
                role="menu"
                aria-label="Actions de la séance"
                className="fixed z-50 min-w-[180px] overflow-hidden rounded-2xl border border-border bg-card shadow-elevated animate-in fade-in zoom-in-95 duration-150"
                style={{ top: menuAnchor.top, right: menuAnchor.right }}
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={closureBusy}
                  onClick={() => {
                    closeMenu(false);
                    setConfirmCancel(true);
                  }}
                  className="flex w-full items-center gap-3 px-4 py-3 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  Annuler la séance
                </button>
              </div>
            </Portal>
          )}

          {(workout.exercises ?? []).some((ex) => ex.exercise_sets.length > 0) && (
            <button
              type="button"
              onClick={() => setListOpen(false)}
              className="h-14 rounded-2xl bg-primary-bright font-card text-[24px] font-extrabold text-background active:scale-[0.99]"
            >
              Une série à la fois
            </button>
          )}

          {/* ── Exercise cards ── */}
          {(workout.exercises ?? []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/50 p-8 text-center">
              <p className="text-sm font-medium text-muted-foreground">
                Aucun exercice — ajoutez-en un ci-dessous
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {(workout.exercises ?? []).map((ex, i) => {
                const exImage = exerciseThumbnail(ex.name, photoOf(ex));
                return (
                  <ActiveExerciseCard
                    key={ex.id}
                    exercise={ex}
                    imageUrl={exImage}
                    lastSession={lastSessions.get(identityKey(ex)) ?? null}
                    pr={stats.prByName.get(identityKey(ex)) ?? null}
                    recoveryMap={recoveryMap}
                    isFirst={i === 0}
                    isLast={i === (workout.exercises ?? []).length - 1}
                    onMoveUp={() => moveExercise(i, i - 1)}
                    onMoveDown={() => moveExercise(i, i + 1)}
                    onOpenStats={() =>
                      setStatsTarget({
                        key: identityKey(ex),
                        name: ex.name,
                        imageUrl: exImage,
                      })
                    }
                  />
                );
              })}
            </div>
          )}

          {/* ── Add exercise ── */}
          <div className="flex gap-2">
            <AddExerciseButton
              onClick={() => setPickerOpen(true)}
              disabled={addExercise.isPending}
            />
            {onOpenCatalog && (
              <button
                type="button"
                onClick={onOpenCatalog}
                aria-label="Ouvrir le catalogue d'exercices"
                className="flex shrink-0 items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-4 text-primary transition-all active:scale-[0.99] hover:border-primary/40 hover:bg-primary/5"
              >
                <BookOpen className="h-4 w-4" />
              </button>
            )}
          </div>
        </>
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
          exerciseKey={statsTarget.key}
          stats={stats}
          imageUrl={statsTarget.imageUrl}
          onClose={() => setStatsTarget(null)}
        />
      )}
    </div>
  );
}
