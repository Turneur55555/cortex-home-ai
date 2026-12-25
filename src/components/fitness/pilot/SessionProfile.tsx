import { cn } from "@/lib/utils";

const BAR_PX = 11;
const GAP_PX = 3;

/**
 * La silhouette d'une séance : une barre par série, d'autant plus haute que la charge est lourde
 * (`setProfile`, `lib/fitness/pilot.ts`). Quand la place manque, toutes les barres se resserrent
 * ensemble. Purement visuelle : le nombre de séries est toujours écrit à côté.
 */
export function SessionProfile({
  profile,
  toneOf,
  className,
}: {
  profile: number[][];
  toneOf: (exercise: number, set: number) => string;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("flex items-end gap-[9px]", className)}>
      {profile.map((bars, exercise) => {
        const gaps = (bars.length - 1) * GAP_PX;
        return (
          <div
            key={exercise}
            className="flex h-full items-end"
            style={{
              flex: `${bars.length} ${bars.length} ${gaps}px`,
              maxWidth: bars.length * BAR_PX + gaps,
              gap: GAP_PX,
            }}
          >
            {bars.map((height, set) => (
              <div
                key={set}
                className={cn("min-w-0 flex-1 rounded-[3px]", toneOf(exercise, set))}
                style={{ height: `${height * 100}%` }}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
