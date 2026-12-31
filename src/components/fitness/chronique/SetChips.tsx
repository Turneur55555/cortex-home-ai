import { Pencil, Plus } from "lucide-react";
import type { PerformedSet } from "@/lib/fitness/performedSets";
import { describeSet, formatWeight } from "@/lib/fitness/pilot";
import { describeEffort } from "@/lib/fitness/timedSets";

/** Les séries d'un exercice d'une séance finie. Toucher en corrige une, « + » en ajoute une. */
export function SetChips({
  sets,
  onEdit,
  onAdd,
}: {
  sets: readonly PerformedSet[];
  onEdit: (index: number) => void;
  onAdd: () => void;
}) {
  return (
    <ol className="flex flex-wrap gap-x-1 gap-y-1.5">
      {sets.map((set, index) => (
        <li key={index}>
          <button
            type="button"
            aria-label={`Série ${index + 1} : ${describeSet(set) ?? "à remplir"}. Corriger`}
            onClick={() => onEdit(index)}
            className="flex h-11 items-center gap-1 rounded-xl bg-white/[0.07] px-2.5 font-card text-[19px] font-bold leading-none active:bg-white/15"
          >
            <span className="whitespace-nowrap">
              {describeEffort(set) ?? "?"}
              {set.weight !== null && set.weight > 0 && (
                <span className="text-[#c3c3cf]"> × {formatWeight(set.weight)} kg</span>
              )}
            </span>
            <Pencil aria-hidden className="h-2.5 w-2.5 text-[#8f8f9e]" />
          </button>
        </li>
      ))}
      <li>
        <button
          type="button"
          aria-label="Ajouter une série"
          onClick={onAdd}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.07] text-primary-glow active:bg-white/15"
        >
          <Plus aria-hidden className="h-4 w-4" />
        </button>
      </li>
    </ol>
  );
}
