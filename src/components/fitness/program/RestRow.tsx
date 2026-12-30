import { useState } from "react";
import { RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { RestSettings } from "@/components/fitness/pilot/PilotRest";
import { restTimer, useRestTimer } from "@/hooks/useRestTimer";
import { describeSeconds, formatClock } from "@/lib/fitness/timedSets";

const ACTION =
  "relative flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white/[0.12] px-3 text-[13px] font-bold active:scale-95";

/** Le repos, sous les séries : l'or monte, un toucher sur le temps le règle. */
export function RestRow() {
  const clock = useRestTimer();
  const [isSetting, setIsSetting] = useState(false);
  if (!clock.isActive) return null;
  const { finished, isPaused, remaining, totalSec } = clock;
  const level = totalSec > 0 ? Math.min(1, 1 - remaining / totalSec) : 1;
  return (
    <div className="relative mt-2.5 flex h-[52px] items-center gap-2 overflow-hidden rounded-[17px] bg-black/35 pl-3.5 pr-2 duration-200 animate-in fade-in slide-in-from-top-1">
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 bg-primary-bright/25 transition-[width] duration-300 ease-linear"
        style={{ width: `${(finished ? 1 : level) * 100}%` }}
      />
      <button
        type="button"
        onClick={() => setIsSetting(true)}
        aria-label="Régler le repos"
        disabled={finished}
        className="relative flex h-full min-w-0 flex-1 items-center gap-2 text-left"
      >
        {/* Le compte à rebours ne se dit pas chaque seconde ; ce qui change (repos, pause, fin) si. */}
        <span aria-live="polite" className="text-[14px] font-bold">
          {finished ? "Repos terminé" : isPaused ? "En pause" : "Repos"}
        </span>
        {!finished && (
          <>
            <span
              role="timer"
              aria-live="off"
              aria-label={`Temps de repos restant : ${describeSeconds(remaining)}`}
              className="font-card text-[27px] font-extrabold tabular-nums leading-none text-primary-glow"
            >
              {formatClock(remaining)}
            </span>
            <SlidersHorizontal aria-hidden className="h-4 w-4 text-[#c3c3cf]" />
          </>
        )}
      </button>
      {finished ? (
        <button type="button" onClick={() => restTimer.restart()} className={ACTION}>
          <RotateCcw aria-hidden className="h-3.5 w-3.5" />
          Relancer
        </button>
      ) : isPaused ? (
        <button type="button" onClick={() => restTimer.resume()} className={ACTION}>
          Reprendre
        </button>
      ) : (
        <button
          type="button"
          aria-label="15 secondes de repos en plus"
          onClick={() => restTimer.extend(15)}
          className={ACTION}
        >
          + 15 s
        </button>
      )}
      <button
        type="button"
        aria-label="Passer le repos"
        onClick={() => restTimer.stop()}
        className={ACTION}
      >
        <X aria-hidden className="h-4 w-4" />
      </button>
      {isSetting && <RestSettings clock={clock} onClose={() => setIsSetting(false)} />}
    </div>
  );
}
