import { useMemo, useState, type ReactNode } from "react";
import { motion, useDragControls, useMotionValue, useTransform } from "framer-motion";
import {
  ChevronLeft,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Share2,
  Shuffle,
  Star,
  Trash2,
} from "lucide-react";
import { AdviceSheet } from "@/components/fitness/exercise-sheet/AdviceSheet";
import { ExerciseStairs } from "@/components/fitness/exercise-sheet/ExerciseStairs";
import { GestureSheet } from "@/components/fitness/exercise-sheet/GestureSheet";
import { MusclesSheet } from "@/components/fitness/exercise-sheet/MusclesSheet";
import { SessionsSheet } from "@/components/fitness/exercise-sheet/SessionsSheet";
import { SimilarSheet } from "@/components/fitness/exercise-sheet/SimilarSheet";
import { ExerciseRecordShareSheet } from "@/components/fitness/ExerciseRecordShareSheet";
import { Portal } from "@/components/Portal";
import { DragSheet } from "@/components/shared/DragSheet";
import { CARD_SURFACE } from "@/components/shared/noteStyles";
import { Row, Rows } from "@/components/shared/Rows";
import { Skeleton } from "@/components/ui/skeleton";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useExerciseAnalysis } from "@/hooks/useExerciseAnalysis";
import { useExerciseCatalogEntry } from "@/hooks/useExerciseCatalogEntry";
import { useExercisePast } from "@/hooks/useExercisePast";
import { useLocalToday } from "@/hooks/useLocalToday";
import { bestMarks } from "@/lib/fitness/exerciseBest";
import {
  exerciseAnimation,
  exerciseGoldImage,
  LIBRARY_CREDIT,
} from "@/lib/fitness/exerciseLibrary";
import { describeSets, whenLabel } from "@/lib/fitness/pilot";
import { bestSet, formatKgRepsFr, nextTarget } from "@/lib/fitness/rpg/playerCard";
import { buildStairs, describeSession, sinceLabel, stairAmount } from "@/lib/fitness/stairs";
import { cn } from "@/lib/utils";

export interface ExerciseSheetActions {
  /** Démarrer une séance avec cet exercice : aucune séance n'est en cours. */
  onStartSession?: () => void;
  /** L'ajouter à la séance en cours. */
  onAddToActiveWorkout?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onPromote?: () => void;
}

type Panel = "menu" | "gesture" | "muscles" | "sessions" | "advice" | "similar" | "share";

const ROUND =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.09] active:scale-95";
/** Glisser d'un bord vers l'autre revient en arrière, comme sur iPhone. */
const BACK_OFFSET = 120;
const BACK_VELOCITY = 500;

/**
 * « L'ESCALIER » (choix de Nathan sur trois maquettes, 30/12/2026) : la fiche d'un exercice. Une marche par charge
 * gagnée, celle d'après, et la marque qui y mène. Les six onglets d'avant sont trois touches (le geste, les muscles,
 * les séances) et un menu.
 */
export function ExerciseSheet({
  exerciseName,
  imageUrl,
  onClose,
  actions,
  similarExercises = [],
  onSelectSimilar,
}: {
  exerciseName: string;
  /** La photo du joueur, pour un exercice que la bibliothèque ne montre pas. */
  imageUrl?: string | null;
  onClose: () => void;
  /** Depuis le catalogue et le choix d'un exercice seulement. */
  actions?: ExerciseSheetActions;
  /** Même muscle principal, fournis par le catalogue. */
  similarExercises?: ReadonlyArray<{ name: string }>;
  onSelectSimilar?: (name: string) => void;
}) {
  useBodyScrollLock();
  const today = useLocalToday();
  const { sessions, isLoading } = useExercisePast(exerciseName);
  const { data: entry } = useExerciseCatalogEntry(exerciseName);
  const { analysis, isTimed } = useExerciseAnalysis(exerciseName, sessions);
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  const then = (action: () => void) => () => {
    close();
    action();
  };

  const stairs = useMemo(() => buildStairs(sessions), [sessions]);
  const marks = useMemo(() => bestMarks(sessions), [sessions]);
  const last = stairs?.last;
  const best = last && bestSet(last.sets, { requireCompleted: false });
  const animation = exerciseAnimation(exerciseName);
  const picture = animation ?? entry?.picture?.url ?? imageUrl ?? null;
  const steps = entry?.instructionSteps ?? [];
  const moving = analysis.muscles.filter((muscle) => muscle.role !== "stabilizer");

  const dragControls = useDragControls();
  const x = useMotionValue(0);
  const shade = useTransform(x, [0, 200], [0.35, 0]);

  const launch = actions?.onAddToActiveWorkout ?? actions?.onStartSession;

  return (
    <Portal>
      {/* Au-dessus du catalogue (z-60) d'où elle s'ouvre. Un clic traverse les portails React : sans
          l'arrêter ici, le premier appui dans la fiche fermerait le catalogue, et elle avec. */}
      <div className="fixed inset-0 z-[65]" onClick={(event) => event.stopPropagation()}>
        <motion.div aria-hidden className="absolute inset-0 bg-black" style={{ opacity: shade }} />
        <motion.section
          aria-label={exerciseName}
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          transition={{ type: "spring", stiffness: 320, damping: 34, mass: 0.9 }}
          drag="x"
          dragListener={false}
          dragControls={dragControls}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={{ left: 0, right: 0.6 }}
          onPointerDown={(event) => {
            // L'escalier défile de côté : il garde son geste.
            if (!(event.target as Element).closest("[data-scrolls-x]")) dragControls.start(event);
          }}
          onDragEnd={(_, info) => {
            if (info.offset.x > BACK_OFFSET || info.velocity.x > BACK_VELOCITY) onClose();
          }}
          className="absolute inset-0 overflow-hidden bg-background"
          style={{ x }}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-gradient-glow opacity-60"
          />
          <div
            // `touch-pan-y` : le navigateur garde le défilement, et laisse à la page le glissé de côté.
            className="relative mx-auto flex h-full w-full max-w-[430px] touch-pan-y flex-col overflow-y-auto overscroll-contain px-4"
            style={{
              paddingTop: "max(1rem, calc(env(safe-area-inset-top) + 0.375rem))",
              paddingBottom: "max(1rem, calc(env(safe-area-inset-bottom) + 0.25rem))",
            }}
          >
            <header className="flex shrink-0 justify-between">
              <button type="button" aria-label="Retour" onClick={onClose} className={ROUND}>
                <ChevronLeft aria-hidden className="-ml-0.5 h-6 w-6" />
              </button>
              <button
                type="button"
                aria-label={`Options : ${exerciseName}`}
                onClick={() => setPanel("menu")}
                className={ROUND}
              >
                <MoreHorizontal aria-hidden className="h-5 w-5" />
              </button>
            </header>

            <h1
              className={cn(
                "mt-3 shrink-0 text-balance px-1 font-card font-extrabold",
                exerciseName.length <= 34 ? "text-[39px]" : "text-[32px]",
                "leading-[0.98]",
              )}
            >
              {exerciseName}
            </h1>
            <p className="mt-1.5 min-h-[18px] shrink-0 px-1 text-[14px] leading-[18px] text-[#c3c3cf]">
              {stairs && last ? (
                <Climbed
                  sessions={sessions.length}
                  gain={stairs.gain}
                  amount={stairAmount(stairs.kind, Math.abs(stairs.gain))}
                  since={sinceLabel(sessions[0].date, today)}
                  when={whenLabel(last.date, today)}
                />
              ) : (
                !isLoading && "Pas encore fait"
              )}
            </p>

            {stairs && last ? (
              <ExerciseStairs
                // Un exercice proche s'ouvre à la place : son escalier se remonte depuis le bas.
                key={exerciseName}
                stairs={stairs}
                image={exerciseGoldImage(exerciseName)}
                today={today}
                justClimbed={describeSets(last.sets)}
                className="-mx-4 min-h-[220px] flex-1"
              />
            ) : isLoading ? (
              <Skeleton className="my-4 min-h-[220px] flex-1 rounded-3xl" />
            ) : (
              <div className="my-4 flex min-h-[220px] flex-1 items-center justify-center [container-type:size]">
                {picture && (
                  <button
                    type="button"
                    aria-label="Voir le geste"
                    onClick={() => setPanel("gesture")}
                    className="aspect-square w-[min(100cqw,100cqh)] overflow-hidden rounded-3xl bg-white active:scale-[0.98]"
                  >
                    <img
                      src={picture}
                      alt=""
                      draggable={false}
                      className="h-full w-full object-contain brightness-105"
                    />
                  </button>
                )}
              </div>
            )}

            {best && last && (
              <div
                className={cn(
                  CARD_SURFACE,
                  "mt-2.5 flex shrink-0 items-center justify-between gap-3 px-5 py-3",
                )}
              >
                <div className="shrink-0">
                  <p className="text-[13px] font-semibold text-[#c3c3cf]">
                    {stairs && stairs.current < stairs.steps.length - 1
                      ? "Pour remonter"
                      : "Pour monter"}
                  </p>
                  <p className="font-card text-[32px] font-extrabold leading-[34px] text-primary-glow">
                    {formatKgRepsFr(nextTarget(best))}
                  </p>
                </div>
                <p className="text-right text-[13px] leading-snug text-[#c3c3cf]">
                  {whenLabel(last.date, today)}
                  <br />
                  <b className="text-foreground">{describeSession(last.sets)}</b>
                </p>
              </div>
            )}

            <div className="mt-3 grid shrink-0 grid-cols-3 gap-2">
              <Tile
                title="Le geste"
                detail={steps.length > 0 ? `${steps.length} étapes` : "en image"}
                onClick={() => setPanel("gesture")}
              />
              <Tile
                title="Muscles"
                detail={musclesLine(moving.map(({ label }) => label))}
                onClick={() => setPanel("muscles")}
              />
              <Tile
                title="Séances"
                detail={
                  sessions.length === 0
                    ? "aucune"
                    : sessions.length === 1
                      ? "la première"
                      : `les ${sessions.length}`
                }
                disabled={sessions.length === 0}
                onClick={() => setPanel("sessions")}
              />
            </div>

            {launch && (
              <button
                type="button"
                onClick={launch}
                className="mt-3 h-[56px] shrink-0 rounded-[20px] bg-primary-bright px-4 font-card text-[23px] font-extrabold text-[#191204] active:scale-[0.98]"
              >
                {actions?.onAddToActiveWorkout
                  ? "Ajouter à la séance en cours"
                  : "Lancer avec cet exercice"}
              </button>
            )}
          </div>
        </motion.section>

        <DragSheet above open={panel === "menu"} title={exerciseName} onClose={close}>
          <div className="flex flex-col gap-3 pb-4">
            <Rows>
              {marks.weight > 0 && (
                <Row icon={Share2} title="Partager mon record" onClick={() => setPanel("share")} />
              )}
              {!isTimed && (
                <Row
                  icon={MessageCircle}
                  title="L'avis du coach"
                  onClick={() => setPanel("advice")}
                />
              )}
              {similarExercises.length > 0 && (
                <Row
                  icon={Shuffle}
                  title="Exercices proches"
                  detail="Le même muscle, autrement"
                  onClick={() => setPanel("similar")}
                />
              )}
              {actions?.onEdit && (
                <Row icon={Pencil} title="Modifier" onClick={then(actions.onEdit)} />
              )}
              {actions?.onPromote && (
                <Row icon={Star} title="Ajouter au catalogue" onClick={then(actions.onPromote)} />
              )}
              {actions?.onDelete && (
                <Row icon={Trash2} title="Supprimer" danger onClick={then(actions.onDelete)} />
              )}
            </Rows>
          </div>
        </DragSheet>
        <GestureSheet
          open={panel === "gesture"}
          picture={picture}
          credit={animation ? LIBRARY_CREDIT : (entry?.picture?.credit ?? null)}
          steps={steps}
          entry={entry ?? null}
          onClose={close}
        />
        <MusclesSheet
          open={panel === "muscles"}
          muscles={analysis.muscles}
          impact={analysis.physicalImpact}
          equipment={entry?.equipment ?? null}
          onClose={close}
        />
        {stairs && (
          <SessionsSheet
            open={panel === "sessions"}
            sessions={sessions}
            stairs={stairs}
            marks={marks}
            comparison={isTimed ? null : analysis.comparison}
            today={today}
            onShare={() => setPanel("share")}
            onClose={close}
          />
        )}
        <AdviceSheet open={panel === "advice"} analysis={analysis} onClose={close} />
        <SimilarSheet
          open={panel === "similar"}
          exercises={similarExercises}
          onSelect={onSelectSimilar && ((name) => then(() => onSelectSimilar(name))())}
          onClose={close}
        />
        {panel === "share" && (
          <ExerciseRecordShareSheet exerciseName={exerciseName} best={marks} onClose={close} />
        )}
      </div>
    </Portal>
  );
}

/** « 36 séances, +15 kg depuis juin ». Redescendu ou pareil, on le dit aussi. */
function Climbed({
  sessions,
  gain,
  amount,
  since,
  when,
}: {
  sessions: number;
  gain: number;
  amount: string;
  since: string;
  when: string;
}): ReactNode {
  if (sessions === 1) return `Une séance, ${when.toLowerCase()}`;
  return (
    <>
      {sessions} séances,{" "}
      {gain === 0 ? (
        "la même marque"
      ) : (
        <b className={gain > 0 ? "text-primary-glow" : "text-warning"}>
          {gain > 0 ? "+" : "−"}
          {amount}
        </b>
      )}{" "}
      depuis {since}
    </>
  );
}

/** « Dos, biceps » ; un seul quand deux ne tiennent pas. */
function musclesLine([first, second]: string[]): string {
  if (!first) return "à découvrir";
  const both = second ? `${first}, ${second.toLowerCase()}` : first;
  return both.length <= 14 ? both : first;
}

function Tile({
  title,
  detail,
  disabled,
  onClick,
}: {
  title: string;
  detail: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="min-h-[54px] min-w-0 rounded-[18px] bg-white/[0.07] px-3 py-2 text-left active:bg-white/15 disabled:opacity-50"
    >
      <span className="block text-[14.5px] font-bold leading-tight">{title}</span>
      <span className="block truncate text-[12.5px] text-[#a9a9b8]">{detail}</span>
    </button>
  );
}
