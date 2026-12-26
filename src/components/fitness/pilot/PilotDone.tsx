import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { CornerButtons, EffortQuestion, PilotPanel } from "@/components/fitness/pilot/PilotPanel";
import { useClosureDurationPreview, type ActiveWorkout } from "@/hooks/use-fitness";
import { looksLoggedAfterTheFact } from "@/lib/fitness/closureReview";
import { plausibleDurationMinutes } from "@/lib/fitness/sessionDuration";
import type { Effort } from "@/lib/fitness/timedSets";
import { describeMinutes } from "@/lib/fitness/weeklyReport";

const AUTO_CLOSE_SECONDS = 20;

/** Secondes avant que la séance se close d'elle-même. Une seule tentative ; un toucher repousse. */
function useAutoClose(enabled: boolean, touches: number, onClose: () => void): number | null {
  const [left, setLeft] = useState(AUTO_CLOSE_SECONDS);
  const [tried, setTried] = useState(false);
  const close = useRef(onClose);
  close.current = onClose;
  const running = enabled && !tried;
  useEffect(() => {
    if (!running) return;
    const deadline = Date.now() + AUTO_CLOSE_SECONDS * 1000;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds > 0) return;
      clearInterval(id);
      setTried(true);
      close.current();
    };
    const id = setInterval(tick, 250);
    tick();
    return () => clearInterval(id);
  }, [running, touches]);
  return running ? left : null;
}

/**
 * Tout est validé : l'or a rempli l'écran. La durée affichée est celle qui sera enregistrée
 * (INVARIANTS §2.3 bis) ; quand elle est douteuse (séance cochée après coup, écran resté ouvert),
 * rien ne se close tout seul, et « Terminer » passe par le récap pour la demander.
 */
export function PilotDone({
  workout,
  sets,
  effort,
  autoClose,
  note,
  busy,
  onEffort,
  onOtherEffort,
  onUndo,
  onOverview,
  onClose,
  onReview,
  onAddExercise,
}: {
  workout: ActiveWorkout;
  sets: number;
  /** La dernière série validée. */
  effort: { planned: Effort; done: Effort } | null;
  autoClose: boolean;
  /** Ce qu'il reste à faire ailleurs (des blocs), à la place du compte à rebours. */
  note: string | null;
  busy: boolean;
  onEffort: (effort: Effort) => void;
  onOtherEffort: () => void;
  onUndo: () => void;
  onOverview: () => void;
  onClose: (durationMinutes: number) => void;
  onReview: () => void;
  onAddExercise: () => void;
}) {
  const { data: preview } = useClosureDurationPreview(workout);
  // Celle de l'arrivée ici : un téléphone reposé une heure sur cet écran n'allonge pas la séance.
  const [minutes, setMinutes] = useState<number | null>(null);
  useEffect(() => {
    setMinutes((known) => known ?? plausibleDurationMinutes(preview));
  }, [preview]);
  const isSure = minutes !== null && !looksLoggedAfterTheFact(minutes, sets);
  const close = () => (isSure ? onClose(minutes) : onReview());

  const [touches, setTouches] = useState(0);
  const left = useAutoClose(autoClose && isSure && !busy, touches, close);
  return (
    <div className="flex h-full flex-col" onPointerDown={() => setTouches((n) => n + 1)}>
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center bg-gradient-to-b from-primary-glow via-primary-bright via-40% to-primary-bright px-5 pt-20 text-center text-background">
        <CornerButtons onUndo={onUndo} onOverview={onOverview} />
        <h1 className="font-card text-[clamp(72px,24vw,112px)] font-extrabold leading-[0.82] tracking-[-0.02em]">
          C'est fait
        </h1>
        <button
          type="button"
          onClick={onReview}
          className="mt-4 flex min-h-11 flex-wrap items-center justify-center gap-x-2 rounded-full px-4 text-[18px] font-semibold active:bg-background/10"
        >
          <span className="whitespace-nowrap">
            {sets} série{sets > 1 ? "s" : ""}
            {isSure ? ` en ${describeMinutes(minutes)}` : ""}
          </span>
          <span className="whitespace-nowrap font-medium underline underline-offset-4">
            {isSure ? "Corriger" : "Indiquer la durée"}
          </span>
        </button>
      </div>

      <PilotPanel>
        {effort && (
          <EffortQuestion
            planned={effort.planned}
            done={effort.done}
            onChoose={onEffort}
            onOther={onOtherEffort}
          />
        )}
        <p
          role={note ? undefined : "timer"}
          className="min-h-5 text-center text-[15px] leading-5 text-muted-foreground"
        >
          {note ?? (left !== null ? `S'enregistre toute seule dans ${left} s` : "")}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={close}
            disabled={busy}
            className="flex h-[clamp(58px,8.2dvh,72px)] flex-1 items-center justify-center rounded-3xl bg-foreground font-card text-[28px] font-extrabold text-background active:scale-[0.98]"
          >
            {busy ? (
              <Loader2 aria-label="Enregistrement" className="h-7 w-7 animate-spin" />
            ) : (
              "Terminer"
            )}
          </button>
          <button
            type="button"
            onClick={onAddExercise}
            disabled={busy}
            className="w-28 rounded-3xl border border-white/15 bg-secondary px-2 text-[14px] font-semibold leading-[18px] active:scale-[0.98]"
          >
            Ajouter un exercice
          </button>
        </div>
      </PilotPanel>
    </div>
  );
}
