import { useState } from "react";
import { CameraOff, SlidersHorizontal } from "lucide-react";
import { GoldClock } from "@/components/fitness/pilot/GoldClock";
import { NumberPad } from "@/components/fitness/pilot/NumberPad";
import { CornerButtons, EffortQuestion, PilotPanel } from "@/components/fitness/pilot/PilotPanel";
import { Sheet } from "@/components/shared/FormComponents";
import { restTimer, type useRestTimer } from "@/hooks/useRestTimer";
import { describeSeconds, type Effort } from "@/lib/fitness/timedSets";
import { cn } from "@/lib/utils";

type RestClock = ReturnType<typeof useRestTimer>;

const PRESETS = [45, 60, 90, 120, 180];

const PILL =
  "flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-background px-4 text-[15px] font-semibold text-foreground ring-1 ring-inset ring-white/10 active:scale-95";

/**
 * Le repos : l'or monte, le temps se lit de l'autre bout de la salle. Quand il est plein, la série
 * suivante s'affiche toute seule.
 */
export function PilotRest({
  clock,
  headline,
  planned,
  done,
  next,
  onEffort,
  onOtherEffort,
  onUndo,
  onOverview,
  onSettings,
  onCameraOff,
}: {
  clock: RestClock;
  headline: string;
  planned: Effort;
  done: Effort;
  next: { name: string; load: string | null };
  onEffort: (effort: Effort) => void;
  onOtherEffort: () => void;
  onUndo: () => void;
  onOverview: () => void;
  onSettings: () => void;
  /** La caméra attend la série suivante ; `null` : elle est éteinte. */
  onCameraOff: (() => void) | null;
}) {
  const left = clock.totalSec > 0 ? Math.min(1, clock.remaining / clock.totalSec) : 0;
  return (
    <div className="flex h-full flex-col">
      <GoldClock
        headline={headline}
        seconds={clock.remaining}
        label={`${describeSeconds(clock.remaining)} de repos`}
        level={1 - left}
        moving={!clock.isPaused}
      >
        <CornerButtons onUndo={onUndo} onOverview={onOverview} />
        <div className="absolute inset-x-0 bottom-4 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={clock.isPaused ? () => restTimer.resume() : onSettings}
            className={PILL}
          >
            <SlidersHorizontal aria-hidden className="h-4 w-4 text-muted-foreground" />
            {clock.isPaused ? "En pause, reprendre" : `Repos de ${describeSeconds(clock.totalSec)}`}
          </button>
          {onCameraOff && (
            <button type="button" onClick={onCameraOff} className={PILL}>
              <CameraOff aria-hidden className="h-4 w-4 text-muted-foreground" />
              Couper la caméra
            </button>
          )}
        </div>
      </GoldClock>

      <PilotPanel>
        <EffortQuestion planned={planned} done={done} onChoose={onEffort} onOther={onOtherEffort} />
        <div className="flex items-center justify-between gap-3 px-1.5">
          <div className="min-w-0">
            <p className="text-[14px] text-muted-foreground">Ensuite</p>
            <p className="mt-0.5 line-clamp-2 text-[17px] font-semibold leading-[21px]">
              {next.name}
            </p>
          </div>
          {next.load && (
            <p className="shrink-0 font-card text-[40px] font-extrabold leading-none">
              {next.load}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => restTimer.stop()}
            className="h-[clamp(58px,8.2dvh,72px)] flex-1 rounded-3xl bg-foreground font-card text-[28px] font-extrabold text-background active:scale-[0.98]"
          >
            Je repars
          </button>
          <button
            type="button"
            onClick={() => restTimer.extend(15)}
            aria-label="15 secondes de repos en plus"
            className="w-24 rounded-3xl border border-white/15 bg-secondary text-[16px] font-semibold active:scale-[0.98]"
          >
            + 15 s
          </button>
        </div>
      </PilotPanel>
    </div>
  );
}

/** Régler le repos : la durée choisie est retenue pour cet exercice, séance après séance. */
export function RestSettings({ clock, onClose }: { clock: RestClock; onClose: () => void }) {
  const [isTyping, setIsTyping] = useState(false);
  const start = (seconds: number) => {
    restTimer.start(seconds, clock.exerciseId);
    onClose();
  };
  if (isTyping)
    return (
      <NumberPad
        field="time"
        value={clock.totalSec}
        onSubmit={start}
        onClose={() => setIsTyping(false)}
      />
    );
  return (
    <Sheet title="Repos" onClose={onClose}>
      <p className="text-[15px] text-muted-foreground">Retenu pour cet exercice.</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {PRESETS.map((seconds) => (
          <button
            key={seconds}
            type="button"
            aria-pressed={clock.totalSec === seconds}
            onClick={() => start(seconds)}
            className={cn(
              "h-14 rounded-2xl text-[16px] font-semibold active:scale-95",
              clock.totalSec === seconds
                ? "bg-primary-bright text-background"
                : "bg-white/[0.07] active:bg-white/15",
            )}
          >
            {describeSeconds(seconds)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            restTimer.pause();
            onClose();
          }}
          className="h-14 rounded-2xl bg-white/[0.07] text-[16px] font-semibold active:bg-white/15"
        >
          Pause
        </button>
      </div>
      <button
        type="button"
        onClick={() => setIsTyping(true)}
        className="mt-3 h-14 w-full rounded-2xl bg-white/[0.07] px-4 text-left text-[16px] font-semibold active:bg-white/15"
      >
        Une autre durée
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={clock.soundEnabled}
        onClick={() => restTimer.setSound(!clock.soundEnabled)}
        className="mt-3 flex h-14 w-full items-center justify-between rounded-2xl bg-white/[0.07] px-4 text-[16px] font-semibold"
      >
        Son à la fin
        <span className="text-muted-foreground">{clock.soundEnabled ? "Activé" : "Coupé"}</span>
      </button>
    </Sheet>
  );
}
