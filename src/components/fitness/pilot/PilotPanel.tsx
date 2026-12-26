import type { ReactNode } from "react";
import { Menu, Undo2 } from "lucide-react";
import { repChoices } from "@/lib/fitness/pilot";
import {
  describeSeconds,
  formatClock,
  heldFor,
  heldSeconds,
  holdChoices,
  type Effort,
} from "@/lib/fitness/timedSets";
import { cn } from "@/lib/utils";

/** Les deux sorties de secours, lisibles sur le noir comme sur l'or. */
export function CornerButtons({
  onUndo,
  onOverview,
}: {
  onUndo: () => void;
  onOverview?: () => void;
}) {
  const button =
    "flex h-11 items-center gap-2 rounded-2xl bg-background px-3.5 text-[15px] font-semibold text-foreground ring-1 ring-inset ring-white/10 active:scale-95";
  return (
    <div
      className="absolute inset-x-5 z-10 flex justify-between"
      style={{ top: "max(1rem, env(safe-area-inset-top))" }}
    >
      <button type="button" onClick={onUndo} className={button}>
        <Undo2 aria-hidden className="h-[18px] w-[18px]" />
        Annuler
      </button>
      {onOverview && (
        <button
          type="button"
          onClick={onOverview}
          aria-label="Voir toute la séance"
          className={button}
        >
          <Menu aria-hidden className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}

/** Le bas de l'écran, noir sur l'or : tout ce qui se touche entre deux séries. */
export function PilotPanel({ children }: { children: ReactNode }) {
  return (
    // `-mt-px` : l'or du dessus et celui-ci se chevauchent, aucun fil sombre entre les deux.
    <div className="relative -mt-px shrink-0 bg-primary-bright px-3 pb-3">
      <div
        className="flex flex-col gap-4 rounded-[36px] bg-background px-[18px] pt-5"
        style={{ paddingBottom: "max(18px, calc(env(safe-area-inset-bottom) - 12px))" }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * « Combien de reps, en vrai ? », sur la série qu'on vient de valider (ou combien de temps, pour une
 * série au temps). 18 séances sur 38 étaient des copies exactes de la précédente (mesuré le
 * 25/12/2026) : la question arrive pendant le repos, quand on a le temps d'y répondre d'un toucher.
 */
export function EffortQuestion({
  planned,
  done,
  onChoose,
  onOther,
}: {
  planned: Effort;
  done: Effort;
  onChoose: (effort: Effort) => void;
  onOther: () => void;
}) {
  const held = heldSeconds(done);
  const timed = held !== null;
  const value = held ?? done.reps ?? 1;
  // Passée des répétitions au temps en se corrigeant : ce qui était prévu ne se compare plus.
  const sameKind = (heldSeconds(planned) !== null) === timed;
  const reference = sameKind ? (heldSeconds(planned) ?? planned.reps ?? value) : value;
  const choices = timed ? holdChoices(reference) : repChoices(reference);
  const isOther = !choices.includes(value);
  const text = (n: number) => (timed ? formatClock(n) : String(n));
  return (
    <div>
      <div className="flex items-center justify-between pl-1.5">
        <h2 className="text-[18px] font-bold">
          {timed ? "Combien, en vrai ?" : "Combien de reps, en vrai ?"}
        </h2>
        <button
          type="button"
          onClick={onOther}
          className={cn(
            "-my-2 h-11 whitespace-nowrap rounded-2xl px-3 text-[15px] font-semibold active:bg-white/10",
            isOther ? "text-primary-glow" : "text-muted-foreground",
          )}
        >
          {isOther ? `Autre : ${text(value)}` : "Autre"}
        </button>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {choices.map((choice) => (
          <button
            key={choice}
            type="button"
            onClick={() => onChoose(timed ? heldFor(choice) : { reps: choice })}
            aria-pressed={choice === value}
            aria-label={timed ? describeSeconds(choice) : `${choice} répétitions`}
            className={cn(
              "h-[clamp(54px,8.5dvh,74px)] rounded-[20px] font-card font-extrabold leading-none active:scale-95",
              timed ? "text-[32px]" : "text-[38px]",
              choice === value ? "bg-primary-bright text-background" : "bg-white/[0.08]",
            )}
          >
            {text(choice)}
          </button>
        ))}
      </div>
    </div>
  );
}
