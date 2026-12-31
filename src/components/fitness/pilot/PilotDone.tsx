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
 * Tout ce qui était prévu est validé : l'or a rempli l'écran.
 *
 * - Séance prévue (démarrée d'un modèle, ou refaite) : elle est finie, et se close d'elle-même. La durée
 *   affichée est celle qui sera enregistrée (INVARIANTS §2.3 bis) ; quand elle est douteuse (séance cochée après
 *   coup, écran resté ouvert), rien ne se close tout seul, et « Terminer » passe par le récap pour la demander.
 * - Séance libre : seul cet exercice est fini. Le 31/12/2026, « Terminer » était le gros bouton, juste sous
 *   « Série faite » : la séance s'est close au premier exercice. Le gros bouton mène à la suite, et terminer
 *   passe toujours par le récap (choix de Nathan, 31/12/2026).
 */
export function PilotDone({
  workout,
  sets,
  effort,
  isPlanned,
  covered,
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
  /** La séance avait un programme, et il est fini. */
  isPlanned: boolean;
  /** Une feuille est ouverte par-dessus : rien ne se close pendant ce temps. */
  covered: boolean;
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
  const close = () => (isPlanned && isSure ? onClose(minutes) : onReview());

  const [touches, setTouches] = useState(0);
  const left = useAutoClose(isPlanned && isSure && !covered && !busy, touches, close);
  const summary = `${sets} série${sets > 1 ? "s" : ""}${isSure ? ` en ${describeMinutes(minutes)}` : ""}`;
  return (
    <div className="flex h-full flex-col" onPointerDown={() => setTouches((n) => n + 1)}>
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center bg-gradient-to-b from-primary-glow via-primary-bright via-40% to-primary-bright px-5 pt-20 text-center text-background">
        <CornerButtons onUndo={onUndo} onOverview={onOverview} />
        <h1 className="font-card text-[clamp(72px,24vw,112px)] font-extrabold leading-[0.82] tracking-[-0.02em]">
          {isPlanned ? (
            "C'est fait"
          ) : (
            <>
              Et
              <br />
              ensuite&nbsp;?
            </>
          )}
        </h1>
        {isPlanned ? (
          <button
            type="button"
            onClick={onReview}
            className="mt-4 flex min-h-11 flex-wrap items-center justify-center gap-x-2 rounded-full px-4 text-[18px] font-semibold active:bg-background/10"
          >
            <span className="whitespace-nowrap">{summary}</span>
            <span className="whitespace-nowrap font-medium underline underline-offset-4">
              {isSure ? "Corriger" : "Indiquer la durée"}
            </span>
          </button>
        ) : (
          <p className="mt-4 text-[18px] font-semibold">{summary}</p>
        )}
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
        {isPlanned && (
          <p
            role="timer"
            className="min-h-5 text-center text-[15px] leading-5 text-muted-foreground"
          >
            {left !== null ? `S'enregistre toute seule dans ${left} s` : ""}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={isPlanned ? close : onAddExercise}
            disabled={busy}
            className="flex h-[clamp(58px,8.2dvh,72px)] flex-1 items-center justify-center rounded-3xl bg-foreground font-card text-[28px] font-extrabold text-background active:scale-[0.98]"
          >
            {busy ? (
              <Loader2 aria-label="Enregistrement" className="h-7 w-7 animate-spin" />
            ) : isPlanned ? (
              "Terminer"
            ) : (
              "Exercice suivant"
            )}
          </button>
          <button
            type="button"
            onClick={isPlanned ? onAddExercise : close}
            disabled={busy}
            className="w-28 rounded-3xl border border-white/15 bg-secondary px-2 text-[14px] font-semibold leading-[18px] active:scale-[0.98]"
          >
            {isPlanned ? "Ajouter un exercice" : "Terminer la séance"}
          </button>
        </div>
      </PilotPanel>
    </div>
  );
}
