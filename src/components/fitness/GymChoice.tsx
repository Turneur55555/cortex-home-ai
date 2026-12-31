import { GYMS } from "@/lib/fitness/config";
import { CHOICE_OFF, CHOICE_ON } from "@/components/shared/noteStyles";
import { cn } from "@/lib/utils";

/** « Où ? » : les salles, d'un toucher. */
export function GymChoice({
  gym,
  onChoose,
}: {
  gym: string | null;
  onChoose: (gym: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {GYMS.map((place) => (
        <button
          key={place}
          type="button"
          aria-pressed={gym === place}
          onClick={() => onChoose(place)}
          className={cn(
            "min-h-12 rounded-2xl px-3 text-[14px] font-semibold",
            gym === place ? CHOICE_ON : CHOICE_OFF,
          )}
        >
          {place}
        </button>
      ))}
    </div>
  );
}
