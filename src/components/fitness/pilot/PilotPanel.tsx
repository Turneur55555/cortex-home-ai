import type { ReactNode } from "react";
import { Menu, Undo2 } from "lucide-react";
import { repChoices } from "@/lib/fitness/pilot";
import { cn } from "@/lib/utils";

/** Les deux sorties de secours, lisibles sur le noir comme sur l'or. */
export function CornerButtons({
  onUndo,
  onOverview,
}: {
  onUndo: () => void;
  onOverview: () => void;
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
      <button
        type="button"
        onClick={onOverview}
        aria-label="Voir toute la séance"
        className={button}
      >
        <Menu aria-hidden className="h-5 w-5" />
      </button>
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
 * « Combien de reps, en vrai ? », sur la série qu'on vient de valider. 18 séances sur 38 étaient
 * des copies exactes de la précédente (mesuré le 25/12/2026) : la question arrive pendant le
 * repos, quand on a le temps d'y répondre d'un toucher.
 */
export function RepsQuestion({
  planned,
  done,
  onChoose,
  onOther,
}: {
  planned: number;
  done: number;
  onChoose: (reps: number) => void;
  onOther: () => void;
}) {
  const choices = repChoices(planned);
  const isOther = !choices.includes(done);
  return (
    <div>
      <div className="flex items-center justify-between pl-1.5">
        <h2 className="text-[18px] font-bold">Combien de reps, en vrai ?</h2>
        <button
          type="button"
          onClick={onOther}
          className={cn(
            "-my-2 h-11 rounded-2xl px-3 text-[15px] font-semibold active:bg-white/10",
            isOther ? "text-primary-glow" : "text-muted-foreground",
          )}
        >
          {isOther ? `Autre : ${done}` : "Autre"}
        </button>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {choices.map((reps) => (
          <button
            key={reps}
            type="button"
            onClick={() => onChoose(reps)}
            aria-pressed={reps === done}
            aria-label={`${reps} répétitions`}
            className={cn(
              "h-[clamp(54px,8.5dvh,74px)] rounded-[20px] font-card text-[38px] font-extrabold leading-none active:scale-95",
              reps === done ? "bg-primary-bright text-background" : "bg-white/[0.08]",
            )}
          >
            {reps}
          </button>
        ))}
      </div>
    </div>
  );
}
