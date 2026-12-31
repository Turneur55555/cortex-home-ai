import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
} from "react";
import { useNavigate } from "@tanstack/react-router";
import { DeferredPart } from "@/components/shared/DeferredPart";
import { lazyWithPreload, preloadWhenIdle } from "@/components/shared/lazyWithPreload";
import { Loader2, AlertCircle } from "lucide-react";
import { BodyMap } from "@/components/fitness/BodyMap";
import { LastSessionRow } from "@/components/fitness/LastSessionRow";
import { RepeatLiveConfirmDialog } from "@/components/fitness/RepeatLiveConfirmDialog";
import { CoachCards } from "@/components/fitness/coach/CoachCards";
import { SessionHand } from "@/components/fitness/hand/SessionHand";
import { TemplateEditorSheet } from "@/components/fitness/templates/TemplateEditorSheet";
import { ActiveWorkoutView } from "@/components/fitness/ActiveWorkoutView";
import { OpenCourseCard } from "@/components/fitness/session/OpenCourseCard";
import { DoneSessionFlow } from "@/components/fitness/session/DoneSessionFlow";
import { SessionRewardScreen } from "@/components/fitness/session/SessionRewardScreen";
import { SessionRecapScreen } from "@/components/fitness/session/SessionRecapScreen";
import { ChroniquesPage } from "@/components/fitness/chronique/ChroniquesPage";
import { OngoingSessionBar } from "@/components/fitness/chronique/OngoingSessionBar";
import { SessionPage } from "@/components/fitness/chronique/SessionPage";
import type { ChroniquesRouting } from "@/lib/fitness/chroniquesRouting";
import { SeancesStageSwitch } from "@/components/fitness/SeancesStageSwitch";
import { SectionReveal } from "@/components/fitness/SectionReveal";
import { PilotDay } from "@/components/fitness/pilot/PilotDay";
import {
  useTrainingHistory,
  useActiveWorkout,
  useStartWorkoutFromTemplate,
  type TrainingSession,
} from "@/hooks/use-fitness";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useOpenCourse } from "@/hooks/useOpenCourse";
import { useReopenWorkout } from "@/hooks/usePastSession";
import { useRecoveryMap } from "@/hooks/useRecoveryMap";

import { computePRs } from "@/utils/fitness/exercise-stats";
import { performedSets } from "@/lib/fitness/performedSets";
import { workoutToTemplateSeed, type TemplateSeedExercise } from "@/lib/fitness/workoutTemplates";
import { countRecords } from "@/lib/fitness/chronicles";
import type { DoneSessionTarget } from "@/lib/fitness/doneSession";

// ── Chargement différé (`components/shared/DeferredPart.tsx`) ─────────────────
// Feuilles ouvertes à la demande : elles ne partent plus avec la page. Le parcours de séance
// (démarrer, saisir, terminer, récompense) reste chargé immédiatement — il doit marcher même si le
// réseau tombe.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- signature générique de React.lazy
function deferredSheet<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  const Lazy = lazyWithPreload(load);
  const Deferred = (props: ComponentProps<T>) => (
    <DeferredPart>
      <Lazy {...props} />
    </DeferredPart>
  );
  return Object.assign(Deferred, { preload: Lazy.preload });
}
const ExerciseCatalogSheet = deferredSheet(() =>
  import("@/components/fitness/ExerciseCatalogSheet").then((m) => ({
    default: m.ExerciseCatalogSheet,
  })),
);

/** Après le premier affichage : tout ce qui est différé est chargé pendant un temps mort (et mis
 *  en cache par le Service Worker), pour rester disponible si le réseau tombe ensuite. */
const DEFERRED_PRELOADS: ReadonlyArray<() => Promise<unknown>> = [ExerciseCatalogSheet.preload];

/** Une séance où au moins une série a été faite. */
const hasSets = (workout: TrainingSession) =>
  workout.exercises.some((exercise) => performedSets(exercise).length > 0);

// ── Composant principal ─────────────────────────────────────────────────────────

type SeancesTabProps = {
  /** Lien (`?demarrer=`) depuis l'Accueil : ouvre « Mes séances » (`nouvelle`) ou le Coach, UNE seule
   *  fois, et seulement si aucune séance n'est en cours (voir l'effet plus bas). */
  initialOpen?: "nouvelle" | "coach";
  /** Deep-link (`?refaire=<id>`) depuis la Carte du jour : ouvre la confirmation « Refaire en
   *  live » de cette séance, UNE seule fois, et seulement si aucune séance n'est en cours. */
  initialRepeatWorkoutId?: string;
} & (
  | { view?: "arene"; chroniques?: undefined }
  | { view: "chroniques"; chroniques: ChroniquesRouting }
);

export function SeancesTab(props: SeancesTabProps = {}) {
  const { initialOpen, initialRepeatWorkoutId } = props;
  const routing = props.view === "chroniques" ? props.chroniques : null;
  const { data, isLoading, error } = useTrainingHistory();
  const { data: activeWorkout, isLoading: activeLoading } = useActiveWorkout();
  // Un cours resté ouvert bloque toute nouvelle séance : il s'affiche à la place, pour être clos.
  const { data: openCourse, isLoading: openCourseLoading } = useOpenCourse();
  const recoveryMap = useRecoveryMap(data);
  const navigate = useNavigate();
  const today = useLocalToday();

  // Chargement différé : préchargement en tâche de fond une fois la page affichée (hors tests).
  useEffect(() => {
    if (import.meta.env.MODE === "test") return;
    return preloadWhenIdle(DEFERRED_PRELOADS);
  }, []);
  const [handOpen, setHandOpen] = useState(false);
  // Ouverture demandée par la Carte du jour de l'Accueil : consommée une seule
  // fois, une fois la séance active CONNUE. Ouvrir la feuille d'office à l'état
  // initial la laisserait « armée » derrière la séance en cours, et elle
  // surgirait à la clôture. Si une séance est en cours, on n'ouvre rien : c'est
  // elle qui s'affiche.
  const pendingAutoOpen = useRef(initialOpen ?? null);
  useEffect(() => {
    if (!pendingAutoOpen.current) return;
    if (activeLoading || openCourseLoading) return;
    const wanted = pendingAutoOpen.current;
    pendingAutoOpen.current = null;
    if (activeWorkout || openCourse) return;
    if (wanted === "coach") setCoachOpen(true);
    else setHandOpen(true);
  }, [activeLoading, openCourseLoading, activeWorkout, openCourse]);
  // La séance clôturée vit ici pour que sa récompense survive au démontage de la séance active.
  const [finishedId, setFinishedId] = useState<string | null>(null);
  // 2e écran du flow de clôture : l'image à partager, affichée après « Continuer » sur l'écran de
  // récompense.
  const [recapOpen, setRecapOpen] = useState(false);
  /** « Partager la séance », depuis son menu. */
  const [shared, setShared] = useState<TrainingSession | null>(null);
  /** « La noter après coup » : la séance passée, à un autre jour. */
  const [doneTarget, setDoneTarget] = useState<DoneSessionTarget | null>(null);
  // « En faire un modèle » : l'éditeur de modèle en mode CRÉATION, pré-rempli depuis la séance passée.
  const [templateSeed, setTemplateSeed] = useState<{
    name: string;
    exercises: TemplateSeedExercise[];
  } | null>(null);
  const [coachOpen, setCoachOpen] = useState(false);
  // Les Chroniques sont une VRAIE ROUTE (`/chroniques`, E20) : la semaine choisie et la séance ouverte
  // viennent de l'URL, via `routing`, jamais d'un état local. Le retour arrière du navigateur, le lien
  // direct et la reprise après rechargement fonctionnent donc.
  const sessionId = routing?.sessionId;
  const openedSession = useMemo(
    () => (sessionId ? ((data ?? []).find((w) => w.id === sessionId) ?? null) : null),
    [sessionId, data],
  );
  // Le contrat de routage est relu à travers une ref : la route le reconstruit à chaque rendu, et
  // l'effet ci-dessous ne doit pas se relancer pour autant (il pourrait naviguer deux fois).
  const routingRef = useRef(routing);
  routingRef.current = routing;
  // Un identifiant qui ne correspond à aucune séance (supprimée, lien périmé) : on retombe sur les
  // Chroniques plutôt que de rester sur un écran vide. On attend que l'historique soit lu — sinon
  // chaque chargement fermerait la séance qu'on vient d'ouvrir.
  useEffect(() => {
    if (!sessionId || isLoading || !data) return;
    if (data.some((w) => w.id === sessionId)) return;
    routingRef.current?.onSessionClose({ replace: true });
  }, [sessionId, isLoading, data]);
  // Le même catalogue depuis les Chroniques et pendant une séance.
  const [catalogOpen, setCatalogOpen] = useState(false);

  const stats = useMemo(() => computePRs(data ?? []), [data]);

  // H1 : « Refaire » démarre une séance LIVE pré-remplie.
  const startFromTemplate = useStartWorkoutFromTemplate();
  // Une confirmation évite un déclenchement accidentel : la séance active démarre aussitôt.
  const [repeatCandidate, setRepeatCandidate] = useState<TrainingSession | null>(null);
  const repeatLive = useCallback(
    (w: TrainingSession) => {
      if (startFromTemplate.isPending) return;
      setRepeatCandidate(w);
    },
    [startFromTemplate],
  );
  // Refaire demandé par la Carte du jour : consommé une seule fois, une fois l'historique ET la
  // séance en cours CONNUS — décider avant, c'est ouvrir une confirmation derrière une séance
  // déjà active, ou ne rien trouver dans un historique pas encore lu.
  const pendingRepeat = useRef(initialRepeatWorkoutId ?? null);
  useEffect(() => {
    const wantedId = pendingRepeat.current;
    if (!wantedId) return;
    if (isLoading || activeLoading || openCourseLoading) return;
    pendingRepeat.current = null;
    if (activeWorkout || openCourse) return;
    const target = data?.find((w) => w.id === wantedId);
    if (target) repeatLive(target);
  }, [isLoading, activeLoading, openCourseLoading, activeWorkout, openCourse, data, repeatLive]);
  const confirmRepeatLive = useCallback(() => {
    const w = repeatCandidate;
    setRepeatCandidate(null);
    if (!w || startFromTemplate.isPending) return;
    startFromTemplate.mutate({
      name: w.name,
      gym_location: w.gym_location,
      // Prévu ce jour-là et laissé de côté, un exercice ne se refait pas.
      exercises: w.exercises.filter((exercise) => performedSets(exercise).length > 0),
    });
  }, [repeatCandidate, startFromTemplate]);

  // Reprendre une séance terminée trop tôt, depuis l'écran de fin ou son menu.
  const reopen = useReopenWorkout();
  const resume = (id: string) => {
    if (reopen.isPending) return;
    reopen.mutate(id, {
      onSuccess: () => {
        setFinishedId(null);
        setRecapOpen(false);
        void navigate({ to: "/seances" });
      },
    });
  };

  // Crée un NOUVEAU modèle réutilisable à partir d'une séance passée.
  const saveAsTemplate = useCallback((w: TrainingSession) => {
    setTemplateSeed({
      name: w.name || "",
      exercises: workoutToTemplateSeed(w.exercises ?? []),
    });
  }, []);

  // CHANTIER 9 (B3) — CE LOADER NE CONCERNE QUE LA SÉANCE ACTIVE.
  //
  // Il existe pour une seule raison : tant qu'on ignore s'il y a une séance
  // en cours, afficher l'écran d'avant séance serait un contresens,
  // immédiatement remplacé par la séance active dès la réponse — l'écran
  // clignote.
  //
  // La condition était `(activeLoading || openCourseLoading) && isLoading`
  // : elle exigeait que l'HISTORIQUE soit AUSSI en cours de chargement pour
  // couvrir la séance active. Or `isLoading` (useWorkouts) est servi par le
  // store local et retombe donc à `false` presque tout de suite, y compris
  // hors ligne : dans le cas courant, le loader disparaissait alors que la
  // séance active n'était pas encore connue, et c'est précisément le
  // clignotement qu'il devait éviter.
  //
  // L'historique, lui, a déjà son propre indicateur dans la vue (le squelette
  // de `PilotDay`) : le sortir d'ici n'enlève aucun retour visuel.
  if (activeLoading || openCourseLoading) {
    return (
      <div
        className="flex h-40 items-center justify-center"
        data-testid="seances-active-workout-loading"
      >
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // ── Post-clôture : écran de récompense, puis l'image à partager ────────────
  const finishedSession = (data ?? []).find((w) => w.id === finishedId);
  const postClose =
    finishedId &&
    (recapOpen && finishedSession ? (
      <SessionRecapScreen
        isEnd
        session={finishedSession}
        onClose={() => {
          setFinishedId(null);
          setRecapOpen(false);
        }}
      />
    ) : (
      <SessionRewardScreen
        workoutId={finishedId}
        recordCount={countRecords(data ?? [], finishedId)}
        onContinue={() => setRecapOpen(true)}
        onResume={() => resume(finishedId)}
      />
    ));

  // ── UN COURS RESTÉ OUVERT ─────────────────────────────────────────────────
  if (!activeWorkout && openCourse) {
    return (
      <section className="flex flex-col gap-5">
        <SeancesStageSwitch active={routing ? "chroniques" : "arene"} />
        <OpenCourseCard course={openCourse} />
        {postClose}
      </section>
    );
  }

  // ── VUE SÉANCE ACTIVE ──────────────────────────────────────────────────────
  // Les Chroniques restent ouvertes pendant une séance : une barre en haut y ramène.
  if (activeWorkout && !routing) {
    return (
      <section className="flex flex-col gap-4">
        <ActiveWorkoutView
          workout={activeWorkout}
          onFinished={({ id }) => {
            setRecapOpen(false);
            setFinishedId(id);
          }}
          onOpenCatalog={() => setCatalogOpen(true)}
          onOpenHistory={() => void navigate({ to: "/chroniques" })}
          onLeave={() => void navigate({ to: "/" })}
        />
        {postClose}
        {/* Catalogue accessible aussi pendant une séance active — bibliothèque
            de référence du module Exercices, atteignable partout dans l'app. */}
        {catalogOpen && <ExerciseCatalogSheet onClose={() => setCatalogOpen(false)} />}
      </section>
    );
  }

  // ── BLOCS PARTAGÉS PAR LES DEUX ÉTAGES ─────────────────────────────────────
  // Feuilles ouvertes depuis une séance passée (« Refaire en direct », « La noter après coup », « En
  // faire un modèle ») et écrans de récompense : montés partout, sinon un appui depuis les Chroniques
  // ne montrerait rien.
  const sharedSheets = (
    <>
      {doneTarget && <DoneSessionFlow target={doneTarget} onClose={() => setDoneTarget(null)} />}
      {shared && <SessionRecapScreen session={shared} onClose={() => setShared(null)} />}

      {templateSeed && (
        <TemplateEditorSheet
          seedName={templateSeed.name}
          seedExercises={templateSeed.exercises}
          onClose={() => setTemplateSeed(null)}
        />
      )}

      {repeatCandidate && (
        <RepeatLiveConfirmDialog
          workoutName={repeatCandidate.name || "cette séance"}
          onConfirm={confirmRepeatLive}
          onCancel={() => setRepeatCandidate(null)}
        />
      )}

      {postClose}
    </>
  );

  // ── UNE SÉANCE PASSÉE (`/chroniques?seance=`) ──────────────────────────────
  // « Retour » referme (retour arrière du navigateur), précédente / suivante remplace. Vérifiée AVANT
  // les semaines : tant que l'historique charge ou que l'identifiant n'est pas résolu, on affiche un
  // chargement, jamais les semaines qui clignoteraient avant la séance.
  if (routing && sessionId) {
    if (!openedSession) {
      return (
        <div className="flex h-40 items-center justify-center" data-testid="chronique-loading">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      );
    }
    const isFree = !activeWorkout && !openCourse;
    const isDone = hasSets(openedSession);
    return (
      <>
        {activeWorkout && <OngoingSessionBar workout={activeWorkout} />}
        <SessionPage
          key={openedSession.id}
          workout={openedSession}
          workouts={data ?? []}
          stats={stats}
          gestures={{
            onResume:
              isFree && openedSession.status === "completed" && openedSession.date === today
                ? () => resume(openedSession.id)
                : null,
            onShare: isDone ? () => setShared(openedSession) : null,
            onRepeatLive: isFree && isDone ? () => repeatLive(openedSession) : null,
            onSaveAsTemplate: isDone ? () => saveAsTemplate(openedSession) : null,
            onLogAgain:
              isFree && isDone
                ? () =>
                    setDoneTarget({
                      date: today,
                      name: openedSession.name.trim() || "Séance",
                      templateId: null,
                      sourceId: openedSession.id,
                    })
                : null,
          }}
          onBack={() => routing.onSessionClose()}
          onOpen={(id) => routing.onSessionOpen(id, "replace")}
          onDeleted={() => routing.onSessionClose({ replace: true })}
        />
        {sharedSheets}
      </>
    );
  }

  // ── LES CHRONIQUES (`/chroniques`) ─────────────────────────────────────────
  if (routing) {
    return (
      <>
        {activeWorkout && <OngoingSessionBar workout={activeWorkout} />}
        <ChroniquesPage
          routing={routing}
          stats={stats}
          onOpenCatalog={() => setCatalogOpen(true)}
        />
        {catalogOpen && <ExerciseCatalogSheet onClose={() => setCatalogOpen(false)} />}
        {sharedSheets}
      </>
    );
  }

  // ── VUE HISTORIQUE ─────────────────────────────────────────────────────────
  return (
    <section className="flex flex-col gap-5">
      {/* ── Les deux étages de Séances : Arène | Chroniques (E20) ─────── */}
      <SeancesStageSwitch active="arene" />

      {/* ── Le Pilote : la semaine, la séance du jour, un bouton ─────── */}
      <PilotDay onOpenHand={() => setHandOpen(true)} />

      <LastSessionRow workouts={data} />

      {error && !isLoading && (
        <div className="rounded-2xl border border-destructive/50 bg-destructive/10 p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-destructive" />
            <div>
              <h3 className="font-semibold text-destructive">Erreur de chargement</h3>
              <p className="mt-1 text-sm text-destructive/80">
                {error instanceof Error ? error.message : "Une erreur est survenue"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── SCAN DES TITANS — récupération musculaire ───────────────── */}
      {data && (
        <SectionReveal>
          <BodyMap mode="recovery" recoveryMap={recoveryMap} />
        </SectionReveal>
      )}

      {handOpen && (
        <SessionHand
          onClose={() => setHandOpen(false)}
          onStarted={() => setHandOpen(false)}
          onCoach={() => setCoachOpen(true)}
        />
      )}

      {coachOpen && (
        <CoachCards
          recoveryMap={recoveryMap}
          onStarted={() => {
            setCoachOpen(false);
            setHandOpen(false);
          }}
          onClose={() => setCoachOpen(false)}
        />
      )}

      {catalogOpen && <ExerciseCatalogSheet onClose={() => setCatalogOpen(false)} />}

      {sharedSheets}
    </section>
  );
}
