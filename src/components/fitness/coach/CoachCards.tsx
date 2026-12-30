import { useMemo, useState } from "react";
import { ChevronRight, Loader2, X } from "lucide-react";
import { Portal } from "@/components/Portal";
import { CARD_SURFACE, MAIN_BUTTON, SOFT_BUTTON } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useStartWorkoutFromTemplate, useTrainingHistory } from "@/hooks/use-fitness";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useLaunchTemplate } from "@/hooks/useLaunchTemplate";
import { useWeekPlanView } from "@/hooks/useWeekPlanView";
import { useWorkoutTemplates, type WorkoutTemplateRow } from "@/hooks/useWorkoutTemplates";
import { coachCards, dealCards, describeContents, type CoachCard } from "@/lib/fitness/coachCards";
import type { MuscleId } from "@/lib/fitness/muscleMapping";
import type { MuscleRecovery } from "@/lib/fitness/recovery";
import { vibrate } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { CoachCardFace } from "./CoachCardFace";
import { RequestSheet } from "./RequestSheet";
import { SessionList } from "./SessionList";

/** Aussi haut que possible sans pousser « Je joue celle-là » hors de l'écran. */
const CARDS_HEIGHT =
  "clamp(250px, calc(100dvh - 408px - env(safe-area-inset-top) - env(safe-area-inset-bottom)), 410px)";
const CHIP =
  "flex h-9 items-center gap-1 rounded-full bg-white/[0.08] px-3 text-[13px] font-semibold";
/** Quelle carte de la donne occupe la grande place, puis les deux petites. */
const DEALT = [0, 1, 2];

/**
 * « Trois cartes » (choix de Nathan sur trois maquettes, 30/12/2026) : le coach a regardé la semaine et propose trois
 * vraies séances. En toucher une la met en avant, « Je joue celle-là » la démarre, « Repioche » en montre d'autres.
 */
export function CoachCards({
  recoveryMap,
  onStarted,
  onClose,
}: {
  recoveryMap: ReadonlyMap<MuscleId, MuscleRecovery>;
  /** Une séance vient de démarrer : à l'appelant de la montrer. */
  onStarted: () => void;
  onClose: () => void;
}) {
  useBodyScrollLock();
  const { plan, today, isLoading } = useWeekPlanView();
  const { data: templates } = useWorkoutTemplates();
  const { data: workouts } = useTrainingHistory();
  const { launch, isPending: launching } = useLaunchTemplate();
  const startSession = useStartWorkoutFromTemplate();

  const [composed, setComposed] = useState<CoachCard<never> | null>(null);
  const [round, setRound] = useState(0);
  const [places, setPlaces] = useState(DEALT);
  const [listOpen, setListOpen] = useState(false);
  const [asking, setAsking] = useState(false);

  const cards = useMemo(
    () =>
      templates && workouts && !isLoading
        ? coachCards<WorkoutTemplateRow>({
            templates,
            workouts,
            recovery: recoveryMap,
            plan,
            now: new Date(),
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- à minuit, `today` change et les cartes avec lui
    [templates, workouts, isLoading, recoveryMap, plan, today],
  );
  const deals = useMemo(
    () =>
      cards && dealCards<CoachCard<WorkoutTemplateRow>>(composed ? [composed, ...cards] : cards),
    [cards, composed],
  );
  const busy = launching || startSession.isPending;

  const play = async (card: CoachCard<WorkoutTemplateRow>) => {
    if (busy) return;
    if (card.template) {
      if (await launch(card.template)) onStarted();
      return;
    }
    startSession.mutate(
      {
        name: card.name,
        gym_location: card.gym,
        exercises: card.exercises.map(({ sets, ...exercise }) => ({
          ...exercise,
          exercise_sets: sets.map((set, index) => ({ ...set, set_number: index + 1 })),
        })),
      },
      { onSuccess: onStarted },
    );
  };
  const deal = (next: number) => {
    vibrate(10);
    setRound(next);
    setPlaces(DEALT);
  };
  /** La petite carte touchée et la grande échangent leurs places. */
  const bringForward = (place: number) => {
    vibrate(10);
    setPlaces((now) => now.map((card, i) => (i === 0 ? now[place] : i === place ? now[0] : card)));
  };

  const dealt = deals?.[round % deals.length];
  const [star, ...others] = dealt ? places.flatMap((place) => dealt[place] ?? []) : [];

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Trois cartes"
        className="fixed inset-0 z-40 bg-background animate-in fade-in duration-200"
        // Un clic traverse les portails React : il ne doit jamais agir sur l'écran du dessous.
        onClick={(event) => event.stopPropagation()}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[500px] bg-gradient-glow opacity-60"
        />
        <div
          className="relative mx-auto flex h-full w-full max-w-[430px] flex-col overflow-y-auto overflow-x-hidden overscroll-contain px-4"
          style={{
            paddingTop: "max(1rem, calc(env(safe-area-inset-top) + 0.375rem))",
            paddingBottom: "max(1.25rem, calc(env(safe-area-inset-bottom) + 0.25rem))",
          }}
        >
          <header className="flex items-start justify-between gap-3 px-1">
            <div>
              <h1 className="font-card text-[40px] font-extrabold leading-none">Trois cartes</h1>
              <p className="mt-1.5 text-[14px] text-[#c3c3cf]">
                Le coach a regardé ta semaine. Choisis.
              </p>
            </div>
            <button
              type="button"
              aria-label="Fermer"
              onClick={onClose}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.09] active:scale-95"
            >
              <X aria-hidden className="h-5 w-5" />
            </button>
          </header>

          {!star || !workouts ? (
            <Skeleton
              className="mt-5 w-full rounded-3xl"
              style={{ height: CARDS_HEIGHT }}
              aria-busy="true"
            />
          ) : (
            <>
              <div
                key={round}
                className="mt-5 grid shrink-0 grid-cols-[228fr_134fr] grid-rows-2 gap-2"
                style={{ height: CARDS_HEIGHT }}
              >
                <CoachCardFace
                  key={star.key}
                  big
                  card={star}
                  label={`Voir les exercices : ${star.name}`}
                  onClick={() => setListOpen(true)}
                />
                {others.map((card, index) => (
                  <CoachCardFace
                    key={card.key}
                    card={card}
                    delay={(index + 1) * 0.07}
                    label={`${card.name}, ${card.minutes} min, ${card.reason}`}
                    onClick={() => bringForward(index + 1)}
                  />
                ))}
              </div>

              <section aria-label="Le coach" className={cn(CARD_SURFACE, "mt-4 shrink-0 p-4")}>
                <p aria-live="polite" className="text-[15px] leading-[1.42]">
                  « {star.advice} »
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setListOpen(true)}
                    className={cn(CHIP, "pr-2 active:bg-white/[0.14]")}
                  >
                    {describeContents(star)}
                    <ChevronRight aria-hidden className="h-4 w-4 text-[#a9a9b8]" />
                  </button>
                  {star.gym && <span className={CHIP}>{star.gym}</span>}
                </div>
              </section>

              <div className="mt-auto shrink-0 pt-2">
                <button
                  type="button"
                  onClick={() => setAsking(true)}
                  className="flex min-h-12 w-full items-center justify-center text-[14px] font-semibold text-primary-glow active:opacity-70"
                >
                  Aucune ne va ? Dis-moi ce que tu veux
                </button>
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => deal(round + 1)}
                    className={cn(SOFT_BUTTON, "h-[60px] w-[118px] rounded-[20px] text-[15.5px]")}
                  >
                    Repioche
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void play(star)}
                    className={cn(
                      MAIN_BUTTON,
                      "h-[60px] flex-1 rounded-[20px] font-card text-[24px] font-extrabold",
                    )}
                  >
                    {busy ? (
                      <Loader2 aria-label="Un instant" className="h-6 w-6 animate-spin" />
                    ) : (
                      "Je joue celle-là"
                    )}
                  </button>
                </div>
              </div>

              <SessionList
                open={listOpen}
                card={star}
                busy={busy}
                onPlay={() => void play(star)}
                onClose={() => setListOpen(false)}
              />
              <RequestSheet
                open={asking}
                workouts={workouts}
                recoveryMap={recoveryMap}
                onComposed={(card) => {
                  setComposed(card);
                  deal(0);
                  setAsking(false);
                }}
                onClose={() => setAsking(false)}
              />
            </>
          )}
        </div>
      </div>
    </Portal>
  );
}
