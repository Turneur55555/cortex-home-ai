import { SlidersHorizontal } from "lucide-react";
import { CornerButtons, PilotPanel, RepsQuestion } from "@/components/fitness/pilot/PilotPanel";
import { Sheet } from "@/components/shared/FormComponents";
import { restTimer, type useRestTimer } from "@/hooks/useRestTimer";
import { cn } from "@/lib/utils";

type RestClock = ReturnType<typeof useRestTimer>;

const PRESETS = [45, 60, 90, 120, 180];

/** « 45 s », « 1 min », « 1 min 30 ». */
function describeSeconds(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes === 0) return `${seconds} s`;
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${String(seconds).padStart(2, "0")}`;
}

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
  onReps,
  onOtherReps,
  onUndo,
  onOverview,
  onSettings,
}: {
  clock: RestClock;
  headline: string;
  planned: number;
  done: number;
  next: { name: string; load: string | null };
  onReps: (reps: number) => void;
  onOtherReps: () => void;
  onUndo: () => void;
  onOverview: () => void;
  onSettings: () => void;
}) {
  const left = clock.totalSec > 0 ? Math.min(1, clock.remaining / clock.totalSec) : 0;
  return (
    <div className="flex h-full flex-col">
      <div className="relative min-h-0 flex-1 [container-type:size]">
        <Face headline={headline} seconds={clock.remaining} className="text-primary-bright" />
        {/* La même face, encre sur or, découverte par le niveau qui monte. */}
        <Face
          aria-hidden
          headline={headline}
          seconds={clock.remaining}
          className={cn(
            "bg-gradient-to-b from-primary-glow via-primary-bright via-40% to-primary-bright text-background",
            !clock.isPaused && "transition-[clip-path] duration-1000 ease-linear",
          )}
          style={{ clipPath: `inset(${left * 100}% 0 0 0)` }}
        />
        <CornerButtons onUndo={onUndo} onOverview={onOverview} />
        <button
          type="button"
          onClick={clock.isPaused ? () => restTimer.resume() : onSettings}
          className="absolute bottom-4 left-1/2 flex h-11 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-background px-4 text-[15px] font-semibold text-foreground ring-1 ring-inset ring-white/10 active:scale-95"
        >
          <SlidersHorizontal aria-hidden className="h-4 w-4 text-muted-foreground" />
          {clock.isPaused ? "En pause, reprendre" : `Repos de ${describeSeconds(clock.totalSec)}`}
        </button>
      </div>

      <PilotPanel>
        <RepsQuestion planned={planned} done={done} onChoose={onReps} onOther={onOtherReps} />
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

function Face({
  headline,
  seconds,
  className,
  ...props
}: { headline: string; seconds: number } & React.ComponentProps<"div">) {
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <div
      {...props}
      className={cn("absolute inset-0 flex flex-col items-center pb-16", className)}
      style={{ ...props.style, paddingTop: "calc(max(1rem, env(safe-area-inset-top)) + 3.75rem)" }}
    >
      <p className="px-5 text-center text-[17px] font-semibold">{headline}</p>
      {/* `role="timer"` nomme le temps sans l'annoncer à chaque seconde. */}
      <p
        role="timer"
        aria-label={`${describeSeconds(seconds)} de repos`}
        className="flex min-h-0 flex-1 items-center font-card font-extrabold leading-none"
        style={{ fontSize: `min(212px, ${time.length > 4 ? 42 : 52}cqw, 42cqh)` }}
      >
        {time.slice(0, -2)}
        {/* Les secondes ont chacune leur case : le temps ne tremble pas en défilant. */}
        {[...time.slice(-2)].map((char, index) => (
          <span key={index} className="w-[0.47em] text-center">
            {char}
          </span>
        ))}
      </p>
    </div>
  );
}

/** Régler le repos : la durée choisie est retenue pour cet exercice, séance après séance. */
export function RestSettings({ clock, onClose }: { clock: RestClock; onClose: () => void }) {
  return (
    <Sheet title="Repos" onClose={onClose}>
      <p className="text-[15px] text-muted-foreground">Retenu pour cet exercice.</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {PRESETS.map((seconds) => (
          <button
            key={seconds}
            type="button"
            aria-pressed={clock.totalSec === seconds}
            onClick={() => {
              restTimer.start(seconds, clock.exerciseId);
              onClose();
            }}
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
