import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
} from "react";
import { DeferredPart } from "@/components/shared/DeferredPart";
import { lazyWithPreload, preloadWhenIdle } from "@/components/shared/lazyWithPreload";
import { Loader2, AlertCircle } from "lucide-react";
import { BodyMap } from "@/components/fitness/BodyMap";
import { LastSessionRow } from "@/components/fitness/LastSessionRow";
import { RepeatLiveConfirmDialog } from "@/components/fitness/RepeatLiveConfirmDialog";
import { StartWorkoutSheet } from "@/components/fitness/StartWorkoutSheet";
import { NewSessionSheet } from "@/components/fitness/templates/NewSessionSheet";
import { SavedTemplatesSheet } from "@/components/fitness/templates/SavedTemplatesSheet";
import { TemplateEditorSheet } from "@/components/fitness/templates/TemplateEditorSheet";
import { ActiveWorkoutView } from "@/components/fitness/ActiveWorkoutView";
import { OpenCourseCard } from "@/components/fitness/session/OpenCourseCard";
import { SessionRewardScreen } from "@/components/fitness/session/SessionRewardScreen";
import { SessionRecapScreen } from "@/components/fitness/session/SessionRecapScreen";
import { ChroniquesPage } from "@/components/fitness/chronique/ChroniquesPage";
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
import { useOpenCourse } from "@/hooks/useOpenCourse";
import { useRecoveryMap } from "@/hooks/useRecoveryMap";

import { computePRs } from "@/utils/fitness/exercise-stats";
import type { WorkoutTemplate } from "@/lib/fitness/engines/types";
import { workoutToTemplateSeed, type TemplateSeedExercise } from "@/lib/fitness/workoutTemplates";
import { buildSessionRecap, type SessionRecap } from "@/lib/fitness/rpg/sessionRecap";
import { computeRecordsBySession } from "@/lib/fitness/chronicles";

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
const CoachSheet = deferredSheet(() =>
  import("./CoachSheet").then((m) => ({ default: m.CoachSheet })),
);
const ExerciseCatalogSheet = deferredSheet(() =>
  import("@/components/fitness/ExerciseCatalogSheet").then((m) => ({
    default: m.ExerciseCatalogSheet,
  })),
);
const WorkoutSheet = deferredSheet(() =>
  import("@/components/fitness/WorkoutSheet").then((m) => ({ default: m.WorkoutSheet })),
);

/** Après le premier affichage : tout ce qui est différé est chargé pendant un temps mort (et mis
 *  en cache par le Service Worker), pour rester disponible si le réseau tombe ensuite. */
const DEFERRED_PRELOADS: ReadonlyArray<() => Promise<unknown>> = [
  ExerciseCatalogSheet.preload,
  WorkoutSheet.preload,
  CoachSheet.preload,
  () => import("@/components/fitness/exercise-sheet/ExerciseProgressionSection"),
];

// ── Composant principal ─────────────────────────────────────────────────────────

type SeancesTabProps = {
  /** Deep-link (`?demarrer=nouvelle`) depuis la Carte du jour de l'Accueil :
   *  ouvre « Choisir une épreuve » d'office, UNE seule fois, et seulement si
   *  aucune séance n'est en cours (voir l'effet plus bas). */
  initialNewSession?: boolean;
  /** Deep-link (`?refaire=<id>`) depuis la Carte du jour : ouvre la confirmation « Refaire en
   *  live » de cette séance, UNE seule fois, et seulement si aucune séance n'est en cours. */
  initialRepeatWorkoutId?: string;
} & (
  | { view?: "arene"; chroniques?: undefined }
  | { view: "chroniques"; chroniques: ChroniquesRouting }
);

export function SeancesTab(props: SeancesTabProps = {}) {
  const { initialNewSession, initialRepeatWorkoutId } = props;
  const routing = props.view === "chroniques" ? props.chroniques : null;
  const { data, isLoading, error } = useTrainingHistory();
  const { data: activeWorkout, isLoading: activeLoading } = useActiveWorkout();
  // Un cours resté ouvert bloque toute nouvelle séance : il s'affiche à la place, pour être clos.
  const { data: openCourse, isLoading: openCourseLoading } = useOpenCourse();
  const recoveryMap = useRecoveryMap(data);
  // RECORDS de la carte récap : la même règle que les Chroniques.
  const muscuWorkouts = useMemo(
    () => (data ?? []).filter((w) => ((w.discipline as string | undefined) ?? "muscu") === "muscu"),
    [data],
  );
  const recordsBySession = useMemo(() => computeRecordsBySession(muscuWorkouts), [muscuWorkouts]);

  const [startOpen, setStartOpen] = useState(false);
  // Chargement différé : préchargement en tâche de fond une fois la page affichée (hors tests).
  useEffect(() => {
    if (import.meta.env.MODE === "test") return;
    return preloadWhenIdle(DEFERRED_PRELOADS);
  }, []);
  const [newSessionSheetOpen, setNewSessionSheetOpen] = useState(false);
  // Ouverture demandée par la Carte du jour de l'Accueil : consommée une seule
  // fois, une fois la séance active CONNUE. Ouvrir la feuille d'office à l'état
  // initial la laisserait « armée » derrière la séance en cours, et elle
  // surgirait à la clôture. Si une séance est en cours, on n'ouvre rien : c'est
  // elle qui s'affiche.
  const pendingAutoOpen = useRef(initialNewSession === true);
  useEffect(() => {
    if (!pendingAutoOpen.current) return;
    if (activeLoading || openCourseLoading) return;
    pendingAutoOpen.current = false;
    if (!activeWorkout && !openCourse) setNewSessionSheetOpen(true);
  }, [activeLoading, openCourseLoading, activeWorkout, openCourse]);
  const [savedTemplatesOpen, setSavedTemplatesOpen] = useState(false);
  const [open, setOpen] = useState(false);
  // La séance clôturée vit ici pour que sa récompense survive au démontage de la séance active.
  const [finished, setFinished] = useState<{
    id: string;
    createdAt: string | null;
    recap: SessionRecap;
  } | null>(null);
  // 2e écran du flow de clôture : carte récap partageable, affichée après
  // « Continuer » sur l'écran de récompense (inchangé).
  const [recapOpen, setRecapOpen] = useState(false);
  const [template, setTemplate] = useState<WorkoutTemplate | null>(null);
  // "Enregistrer comme séance sauvegardée" (menu ⋮) : ouvre l'éditeur de
  // modèle déjà développé (Module 2) en mode CRÉATION, pré-rempli depuis la
  // séance passée sélectionnée. Sans lien avec `template`/`open` ci-dessus,
  // qui restent la saisie rétroactive "Enregistrer comme séance passée".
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
      gym_location: (w as { gym_location?: string | null }).gym_location ?? null,
      exercises: w.exercises ?? [],
    });
  }, [repeatCandidate, startFromTemplate]);

  // Saisie rétroactive (ancien « Refaire ») — accessible via le menu ⋮ d'une séance.
  const openFromTemplate = useCallback((w: TrainingSession) => {
    if (!w.id || !w.exercises) return;
    setTemplate({
      name: w.name || "Séance sans nom",
      exercises: (w.exercises ?? []).map((ex) => ({
        name: ex.name || "Exercice inconnu",
        sets: ex.sets != null ? String(ex.sets) : "",
        reps: ex.reps != null ? String(ex.reps) : "",
        weight: ex.weight != null ? String(ex.weight) : "",
        image_path: ex.image_path ?? null,
      })),
    });
    setOpen(true);
  }, []);

  // Crée un NOUVEAU modèle réutilisable à partir d'une séance passée —
  // accessible via le menu ⋮ d'une séance, distinct et sans impact sur
  // openFromTemplate ci-dessus.
  const saveAsTemplate = useCallback((w: TrainingSession) => {
    setTemplateSeed({
      name: w.name || "",
      exercises: workoutToTemplateSeed(w.exercises ?? []),
    });
  }, []);

  /** Séance préparée par Sensei : relue dans WorkoutSheet avant enregistrement. */
  const handleCoachResult = useCallback((generated: WorkoutTemplate) => {
    setCoachOpen(false);
    setTemplate(generated);
    setOpen(true);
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

  // ── Post-clôture : écran de récompense, puis carte récap partageable ───────
  const finishSession = (id: string, createdAt: string | null, recap: SessionRecap) => {
    setRecapOpen(false);
    setFinished({ id, createdAt, recap });
  };
  const finishedRecords = finished
    ? (recordsBySession.get(finished.id) ?? []).filter((r) => !r.isNew).length
    : 0;
  const postClose =
    finished &&
    (recapOpen ? (
      <SessionRecapScreen
        recap={finished.recap}
        date={finished.createdAt ? new Date(finished.createdAt) : undefined}
        prCount={finishedRecords}
        onFinish={() => {
          setFinished(null);
          setRecapOpen(false);
        }}
      />
    ) : (
      <SessionRewardScreen
        workoutId={finished.id}
        recordCount={finishedRecords}
        onContinue={() => setRecapOpen(true)}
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
  if (activeWorkout) {
    return (
      <section className="flex flex-col gap-4">
        <ActiveWorkoutView
          workout={activeWorkout}
          recoveryMap={recoveryMap}
          onFinished={(w) =>
            finishSession(w.id, w.created_at, buildSessionRecap(w.exercises ?? []))
          }
          onOpenCatalog={() => setCatalogOpen(true)}
        />
        {postClose}
        {/* Catalogue accessible aussi pendant une séance active — bibliothèque
            de référence du module Exercices, atteignable partout dans l'app. */}
        {catalogOpen && (
          <ExerciseCatalogSheet onClose={() => setCatalogOpen(false)} stats={stats} />
        )}
      </section>
    );
  }

  // ── BLOCS PARTAGÉS PAR LES DEUX ÉTAGES ─────────────────────────────────────
  // Feuilles ouvertes depuis une séance passée (« Refaire en direct », « La noter après coup », « En
  // faire un modèle ») et écrans de récompense : montés partout, sinon un appui depuis les Chroniques
  // ne montrerait rien.
  const sharedSheets = (
    <>
      {open && (
        <WorkoutSheet
          template={template}
          priorPRs={stats.prByName}
          onClose={() => {
            setOpen(false);
            setTemplate(null);
          }}
        />
      )}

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
    return (
      <>
        <SessionPage
          key={openedSession.id}
          workout={openedSession}
          workouts={data ?? []}
          stats={stats}
          copies={{
            onRepeatLive: () => repeatLive(openedSession),
            onSaveAsTemplate: () => saveAsTemplate(openedSession),
            onLogAgain: () => openFromTemplate(openedSession),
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
        <ChroniquesPage
          routing={routing}
          stats={stats}
          onOpenCatalog={() => setCatalogOpen(true)}
        />
        {catalogOpen && (
          <ExerciseCatalogSheet onClose={() => setCatalogOpen(false)} stats={stats} />
        )}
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
      <PilotDay onChooseOther={() => setNewSessionSheetOpen(true)} />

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

      {newSessionSheetOpen && (
        <NewSessionSheet
          onClose={() => setNewSessionSheetOpen(false)}
          onChooseBlank={() => setStartOpen(true)}
          onChooseSaved={() => setSavedTemplatesOpen(true)}
          onChooseCoach={() => setCoachOpen(true)}
        />
      )}

      {startOpen && <StartWorkoutSheet onClose={() => setStartOpen(false)} />}

      {savedTemplatesOpen && (
        <SavedTemplatesSheet
          onClose={() => setSavedTemplatesOpen(false)}
          onStarted={() => setSavedTemplatesOpen(false)}
        />
      )}

      {coachOpen && (
        <CoachSheet
          onClose={() => setCoachOpen(false)}
          onResult={handleCoachResult}
          recoveryMap={recoveryMap}
        />
      )}

      {catalogOpen && <ExerciseCatalogSheet onClose={() => setCatalogOpen(false)} stats={stats} />}

      {sharedSheets}
    </section>
  );
}
