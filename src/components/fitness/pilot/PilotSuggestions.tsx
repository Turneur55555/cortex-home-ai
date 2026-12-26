import { ChevronRight, Dumbbell } from "lucide-react";
import { Sheet } from "@/components/shared/FormComponents";
import type { useExerciseSuggestions } from "@/hooks/useExerciseSuggestions";
import { exerciseIllustration } from "@/lib/fitness/exerciseIllustrations";

/** « Un autre exercice ? » : trois propositions au plus, le joueur choisit. */
export function PilotSuggestions({
  search,
  onRetry,
  onPick,
  onBrowse,
  onClose,
}: {
  search: ReturnType<typeof useExerciseSuggestions>;
  onRetry: () => void;
  onPick: (name: string) => void;
  onBrowse: () => void;
  onClose: () => void;
}) {
  const { data: suggestions, error, isPending, variables } = search;
  return (
    <Sheet title="Quel exercice ?" onClose={onClose}>
      {variables && (
        <img
          src={variables.strip}
          alt="Les images envoyées à l'IA"
          className="h-28 w-full rounded-2xl bg-white/[0.05] object-contain"
        />
      )}
      <p className="mt-3 text-[15px] leading-5 text-muted-foreground">
        {isPending
          ? "Je compare ces images à tes exercices…"
          : (error?.message ?? "Touche le bon, je le mets dans ta séance.")}
      </p>

      <ul className="mt-3 flex flex-col gap-2">
        {isPending &&
          [1, 2, 3].map((row) => (
            <li key={row} className="h-[76px] animate-pulse rounded-2xl bg-white/[0.05]" />
          ))}
        {suggestions?.map(({ name, group }) => {
          const picture = exerciseIllustration(name);
          return (
            <li key={name}>
              <button
                type="button"
                onClick={() => onPick(name)}
                className="flex min-h-[76px] w-full items-center gap-3.5 rounded-2xl bg-white/[0.07] p-2.5 text-left active:bg-white/15"
              >
                <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/[0.07]">
                  {picture ? (
                    <img src={picture} alt="" className="h-full w-full bg-white object-contain" />
                  ) : (
                    <Dumbbell aria-hidden className="h-6 w-6 text-muted-foreground" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-semibold leading-[21px]">{name}</span>
                  <span className="mt-0.5 block text-[14px] text-muted-foreground">{group}</span>
                </span>
                <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-muted-foreground" />
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 flex gap-2">
        {error && (
          <button type="button" onClick={onRetry} className={ACTION}>
            Réessayer
          </button>
        )}
        <button type="button" onClick={onBrowse} className={ACTION}>
          Chercher dans la liste
        </button>
      </div>
    </Sheet>
  );
}

const ACTION =
  "h-14 flex-1 rounded-2xl bg-white/[0.07] text-[15px] font-semibold active:bg-white/15";
