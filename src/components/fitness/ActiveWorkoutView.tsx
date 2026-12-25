import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Layers,
  Loader2,
  MoreVertical,
  Trophy,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Sheet } from "@/components/shared/FormComponents";
import type { ActiveWorkout } from "@/hooks/use-fitness";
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
import { exerciseIllustration } from "@/lib/fitness/exerciseIllustrations";
import { computePRs, computeRanksByName } from "@/utils/fitness/exercise-stats";
import { ExercisePickerSheet, type PickedExercise } from "./ExercisePickerSheet";
import { computeRecentExercises, identityKey } from "@/lib/fitness/recentExercises";
import { indexExerciseHistory } from "@/lib/fitness/startingSets";
import { useLastExerciseSessions } from "@/hooks/useLastExerciseSession";
import { ExerciseSheet } from "./ExerciseSheet";
import { Portal } from "@/components/Portal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { useUserExercisePhotos, resolveCustomExerciseMuscles } from "@/hooks/useUserExercisePhotos";
import { useExerciseMediaForExercises } from "@/hooks/useExerciseCatalogEntry";
import { useBodyweightKg } from "@/hooks/useBodyTracking";
// Musculation hybride (2026-08-04) — blocs métriques (course/cardio/HYROX/
// autre) ajoutés à l'intérieur de la séance active Musculation. Réutilise
// intégralement l'architecture de la séance active générique (workout_segments,
// ActiveExerciseCard kind="generic", ExercisePickerSheet) — voir
// useActiveWorkoutSegments (useGenericActiveSession.ts) pour le contrat de
// partage de cache qui rend ceci possible sans dupliquer les mutations.
import {
  HYBRID_BLOCKS_KEY,
  useActiveWorkoutSegments,
  useAddGenericSegment,
} from "@/hooks/useGenericActiveSession";
import { groupByExerciseLabel } from "@/lib/fitness/segmentStats";
import { BLOCK_ENGINES } from "@/lib/fitness/engines/registry";
import type { DisciplineId } from "@/lib/fitness/engines/types";
import { DisciplineIcon } from "./session/DisciplineIcon";
import { SegmentAnalysisSheet } from "./session/SegmentAnalysisSheet";
import { SessionGoalBar } from "./session/SessionGoalBar";
import { SessionClosureSheet } from "./session/SessionClosureSheet";
import { useScreenWakeLock } from "@/hooks/useScreenWakeLock";
import { useAuth } from "@/hooks/use-auth";
import { toRankState } from "@/hooks/useExerciseProgression";
import { localDateYMD } from "@/lib/dates";
import {
  describeNextRank,
  detectSessionHighlight,
  evaluateLiveRank,
  rankHistoryByExercise,
  tierLabel,
  type ExerciseLiveSnapshot,
  type LiveRank,
} from "@/lib/fitness/rank/liveRank";
import type {
  SessionInput,
  SessionSetInput,
} from "../../../supabase/functions/_shared/rankEngine.ts";
import type { RankState } from "@/lib/fitness/exerciseRanks";
import { loadSeenRankTier, saveSeenRankTier } from "@/lib/fitness/rpg/rankUpSeen";
import { RankUpOverlay } from "./RankUpOverlay";
import {
  applyClosureDecision,
  closureDecision,
  reviewSessionBeforeClosure,
  type ClosureDecision,
} from "@/lib/fitness/closureReview";

const EMPTY_HISTORY: SessionInput[] = [];

interface LiveRankCacheEntry {
  history: SessionInput[];
  setsSignature: string;
  bodyweightKg: number;
  date: string;
  value: LiveRank;
}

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

  // ── Musculation hybride : blocs métriques de CETTE séance ──────────────
  const { data: hybridWorkout } = useActiveWorkoutSegments(
    workout.id ? { id: workout.id, discipline: "muscu" } : null,
  );
  const addBlock = useAddGenericSegment();
  const sortedBlocks = useMemo(
    () => [...(hybridWorkout?.segments ?? [])].sort((a, b) => a.position - b.position),
    [hybridWorkout],
  );
  const blockGroups = useMemo(() => groupByExerciseLabel(sortedBlocks), [sortedBlocks]);
  const [blockDiscipline, setBlockDiscipline] = useState<DisciplineId>(BLOCK_ENGINES[0].id);
  // Simplification UX (2026-08-06) : plus de barre de pastilles permanente
  // "Cardio | HYROX | Course | Activité accompagnée | Autre" — un seul
  // bouton "Ajouter un bloc" ouvre ce choix compact, puis enchaîne sur le
  // même ExercisePickerSheet qu'avant (pipeline hybride inchangé).
  const [blockTypePickerOpen, setBlockTypePickerOpen] = useState(false);
  const [blockPickerOpen, setBlockPickerOpen] = useState(false);
  const [blockStats, setBlockStats] = useState<{ label: string; discipline: DisciplineId } | null>(
    null,
  );

  const handlePickBlock = async (picked: PickedExercise) => {
    setBlockPickerOpen(false);
    const label = picked.name.trim();
    if (!label) return;
    await addBlock.mutateAsync({
      workoutId: workout.id,
      label,
      metrics: {},
      position: sortedBlocks.length,
      discipline: blockDiscipline,
      cacheKey: HYBRID_BLOCKS_KEY,
    });
  };

  const { data: userPhotos } = useUserExercisePhotos();

  // Carte de séance V3 (2026-07-29) — deux requêtes batchées (jamais une par
  // carte) : médias du dataset (photo/GIF, seule information "catalogue"
  // encore affichée sur la carte — le reste vit exclusivement dans la fiche
  // détaillée) et poids de corps pour le rang RPG. Le rang lui-même est
  // calculé en mémoire à partir de `allWorkouts` (déjà chargé), voir
  // computeRanksByName.
  //
  // CHANTIER A (AUD-02) : la lecture portait sur TOUTE la table
  // `exercise_media` (2 566 lignes) pour afficher la poignée d'exercices de
  // la séance en cours — et se faisait de surcroît raboter en silence par
  // `max-rows`. Elle ne demande plus que les médias des exercices
  // réellement affichés ici.
  const exerciseReferenceIds = useMemo(
    () => (workout.exercises ?? []).map((ex) => ex.exercise_reference_id ?? null),
    [workout.exercises],
  );
  const { data: catalogMedia } = useExerciseMediaForExercises(exerciseReferenceIds);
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

  const ranksByName = useMemo(
    () => computeRanksByName(allWorkouts, bodyweightKg),
    [allWorkouts, bodyweightKg],
  );

  // ── Rang pendant la séance (`lib/fitness/rank/liveRank.ts`) ───────────────
  // Le VRAI moteur de rang tourne sur l'historique (séance en cours exclue) PLUS les séries
  // validées du jour : le fanion de la carte suit la séance, la carte dit ce qui sépare du
  // grade suivant, et une montée de grade se célèbre au moment où elle se produit. Purement
  // visuel : la promotion officielle et son XP restent arbitrées côté serveur à la clôture.
  const { user } = useAuth();
  const rankHistory = useMemo(
    () => rankHistoryByExercise(allWorkouts, workout.id),
    [allWorkouts, workout.id],
  );
  const sessionDate = useMemo(
    () => localDateYMD(new Date(workout.created_at)),
    [workout.created_at],
  );
  // Cache par exercice : seul l'exercice dont une série vient de changer est recalculé.
  const liveRankCache = useRef(new Map<string, LiveRankCacheEntry>());
  const live = useMemo(() => {
    const byKey = new Map<string, { name: string; sets: SessionSetInput[] }>();
    for (const ex of workout.exercises ?? []) {
      const key = identityKey(ex);
      const entry = byKey.get(key) ?? { name: ex.name, sets: [] };
      for (const s of ex.exercise_sets ?? []) {
        if (s.completed) entry.sets.push({ reps: s.reps, weight: s.weight });
      }
      byKey.set(key, entry);
    }
    const ranks = new Map<string, LiveRank>();
    const bestWeight = new Map<string, number | null>();
    const validatedCount = new Map<string, number>();
    const names = new Map<string, string>();
    for (const [key, { name, sets }] of byKey) {
      names.set(key, name);
      validatedCount.set(key, sets.length);
      const weights = sets
        .filter((s) => (s.reps ?? 0) > 0)
        .map((s) => s.weight ?? 0)
        .filter((w) => w > 0);
      bestWeight.set(key, weights.length > 0 ? Math.max(...weights) : null);
      const history = rankHistory.get(key) ?? EMPTY_HISTORY;
      const setsSignature = JSON.stringify(sets);
      const cached = liveRankCache.current.get(key);
      if (
        cached &&
        cached.history === history &&
        cached.setsSignature === setsSignature &&
        cached.bodyweightKg === bodyweightKg &&
        cached.date === sessionDate
      ) {
        ranks.set(key, cached.value);
        continue;
      }
      const value = evaluateLiveRank({
        exerciseName: name,
        history,
        currentSets: sets,
        bodyweightKg,
        today: sessionDate,
      });
      liveRankCache.current.set(key, {
        history,
        setsSignature,
        bodyweightKg,
        date: sessionDate,
        value,
      });
      ranks.set(key, value);
    }
    return { ranks, bestWeight, validatedCount, names };
  }, [workout.exercises, rankHistory, bodyweightKg, sessionDate]);

  // Célébrations : au plus une à la fois, jamais au premier calcul (reprise de séance), jamais
  // avant que l'historique soit chargé (sinon tout paraîtrait « nouveau »).
  const [rankUp, setRankUp] = useState<RankState | null>(null);
  // Stable : la cinématique relance ses minuteurs et ses confettis quand ce rappel change.
  const endRankUp = useCallback(() => setRankUp(null), []);
  const highlightBaseline = useRef<Map<string, ExerciseLiveSnapshot> | null>(null);
  useEffect(() => {
    if (!allWorkouts) return;
    const next = new Map<string, ExerciseLiveSnapshot>();
    const seen = new Map<string, number | null>();
    for (const [key, lr] of live.ranks) {
      next.set(key, {
        tierIndex: lr.tierIndex,
        promoted: lr.promoted,
        bestWeight: live.bestWeight.get(key) ?? null,
      });
      const name = live.names.get(key);
      seen.set(key, user && name ? loadSeenRankTier(user.id, name) : null);
    }
    const highlight = detectSessionHighlight(highlightBaseline.current, next, {
      priorRecordByKey: stats.prByName,
      seenTierByKey: seen,
    });
    highlightBaseline.current = next;
    if (!highlight) return;
    const name = live.names.get(highlight.key) ?? "";
    if (highlight.kind === "rankUp") {
      const lr = live.ranks.get(highlight.key);
      setRankUp(toRankState(highlight.tierIndex, lr?.masteryPercent ?? 0));
      if (user && name) saveSeenRankTier(user.id, name, highlight.tierIndex);
    } else {
      toast.success(`Nouveau record · ${name}`, {
        description: `${highlight.weight.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg`,
        icon: <Trophy className="h-4 w-4 text-warning" />,
      });
    }
  }, [live, allWorkouts, stats, user]);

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

  // Photo du joueur, dessin du catalogue, puis média du dataset : une image par exercice.
  const pictures = useMemo(() => {
    const byExercise = new Map<string, ExercisePicture>();
    for (const ex of workout.exercises ?? []) {
      const photo =
        (ex.image_path ? imageUrls?.get(ex.image_path) : null) ?? userPhotos?.get(identityKey(ex));
      const media = catalogMedia?.get(ex.exercise_reference_id ?? "");
      const url =
        photo ?? exerciseIllustration(ex.name) ?? media?.primaryGifUrl ?? media?.primaryPhotoUrl;
      if (url) byExercise.set(ex.id, { url, drawing: !photo });
    }
    return byExercise;
  }, [workout.exercises, imageUrls, userPhotos, catalogMedia]);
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
        segments: hybridWorkout?.segments ?? [],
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

  const liveRankState = (key: string): RankState | null => {
    const lr = live.ranks.get(key);
    if (!lr) return null;
    // Jamais un « Mortel » inventé : sans historique ni série validée, pas de fanion.
    if (lr.beforeTierIndex === null && (live.validatedCount.get(key) ?? 0) === 0) return null;
    return toRankState(lr.tierIndex, lr.masteryPercent);
  };
  const nextRankLine = (key: string) => {
    const lr = live.ranks.get(key);
    const text = describeNextRank(lr?.next ?? null);
    if (!lr?.next || !text) return null;
    const label = tierLabel(lr.next.tierIndex);
    return { ...text, rankKey: label.rankKey, rankLabel: label.rankLabel };
  };

  return (
    <div className="flex flex-col gap-4">
      {isPiloting ? (
        <PilotView
          workout={workout}
          history={history}
          bodyweightKg={bodyweightKg}
          pictures={pictures}
          openBlocks={sortedBlocks.filter((block) => !block.completed).length}
          busy={closureBusy}
          covered={
            closureReviewOpen || confirmCancel || pickerOpen || statsTarget !== null || !!rankUp
          }
          onFinish={requestFinish}
          onClose={(minutes) =>
            void handleFinish(
              closureDecision(reviewSessionBeforeClosure(workout.exercises), null),
              minutes,
            )
          }
          onAddExercise={() => setPickerOpen(true)}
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
                const exImage =
                  (ex.image_path ? imageUrls?.get(ex.image_path) : null) ??
                  userPhotos?.get(identityKey(ex)) ??
                  exerciseIllustration(ex.name);
                const datasetEntry = ex.exercise_reference_id
                  ? catalogMedia?.get(ex.exercise_reference_id)
                  : undefined;
                return (
                  <ActiveExerciseCard
                    kind="muscu"
                    key={ex.id}
                    exercise={ex}
                    imageUrl={exImage}
                    datasetPhotoUrl={datasetEntry?.primaryPhotoUrl ?? null}
                    datasetGifUrl={datasetEntry?.primaryGifUrl ?? null}
                    rank={
                      liveRankState(identityKey(ex)) ?? ranksByName.get(identityKey(ex)) ?? null
                    }
                    nextRank={nextRankLine(identityKey(ex))}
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

          {/* ── Blocs hybrides (course/cardio/HYROX/autre) ──────────────────────
              Séance Musculation nativement hybride (2026-08-04) : force et
              blocs métriques cohabitent dans la même séance, sans écran de
              choix "Musculation / HYROX / Hybride" — l'utilisateur ajoute
              simplement ce dont il a besoin. `discipline` reste "muscu" en
              base (voir useFinishWorkout) ; chaque bloc porte SA propre
              discipline (workout_segments.discipline), jamais lu par le
              moteur de Rang (feedsRankEngine réservé à "muscu"/exercises). ── */}
          {blockGroups.length > 0 && (
            <div className="flex flex-col gap-3">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                <Layers className="h-3.5 w-3.5" />
                Blocs
              </p>
              {blockGroups.map((g) => {
                const groupDiscipline: DisciplineId = g.instances[0]?.discipline ?? "autre";
                return (
                  <ActiveExerciseCard
                    kind="generic"
                    key={g.key}
                    group={g}
                    workoutId={workout.id}
                    discipline={groupDiscipline}
                    nextPosition={sortedBlocks.length}
                    cacheKey={HYBRID_BLOCKS_KEY}
                    onOpenStats={(rawLabel) =>
                      setBlockStats({ label: rawLabel, discipline: groupDiscipline })
                    }
                  />
                );
              })}
            </div>
          )}

          {/* ── Ajouter un bloc — un seul bouton, le choix du type (course/
              cardio/HYROX/activité accompagnée/autre) se fait dans un sheet
              compact au clic, puis enchaîne sur le même ExercisePickerSheet
              qu'avant (pipeline hybride inchangé : workout_segments,
              HYBRID_BLOCKS_KEY, Exercise-Central, mutations génériques). ── */}
          <AddExerciseButton
            label="Ajouter un bloc"
            onClick={() => setBlockTypePickerOpen(true)}
            disabled={addBlock.isPending}
          />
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

      {blockTypePickerOpen && (
        <Sheet title="Type de bloc" onClose={() => setBlockTypePickerOpen(false)}>
          <div className="grid grid-cols-2 gap-3">
            {BLOCK_ENGINES.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => {
                  setBlockDiscipline(e.id);
                  setBlockTypePickerOpen(false);
                  setBlockPickerOpen(true);
                }}
                className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-surface p-4 text-center transition-colors hover:border-primary/40"
              >
                <span
                  className={
                    "flex h-11 w-11 items-center justify-center rounded-xl bg-white/5 " +
                    e.accentClassName
                  }
                >
                  <DisciplineIcon icon={e.icon} className="h-5 w-5" />
                </span>
                <span className="text-xs font-semibold text-foreground">{e.label}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {blockPickerOpen && (
        <ExercisePickerSheet
          discipline={blockDiscipline}
          recentExercises={[]}
          onSelect={handlePickBlock}
          onClose={() => setBlockPickerOpen(false)}
        />
      )}

      {blockStats && (
        <SegmentAnalysisSheet
          rawLabel={blockStats.label}
          discipline={blockStats.discipline}
          onClose={() => setBlockStats(null)}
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

      {/* Montée de grade pendant la séance — même cinématique que la fiche d'exercice. */}
      <RankUpOverlay rank={rankUp} onDone={endRankUp} />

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
