import { Check, Plus } from "lucide-react";
import { WorkoutTimer } from "@/components/fitness/WorkoutTimer";
import { Sheet } from "@/components/shared/FormComponents";
import type { ActiveExercise, ActiveWorkout } from "@/hooks/use-fitness";
import { sessionProgress } from "@/lib/fitness/pilot";
import { cn } from "@/lib/utils";

/** Toute la séance : sauter à un exercice, ajouter une série, revenir à la liste complète. */
export function PilotOverview({
  workout,
  currentId,
  onJump,
  onAddSet,
  onAddExercise,
  onReduce,
  onFinish,
  onClose,
}: {
  workout: ActiveWorkout;
  currentId: string | null;
  onJump: (exercise: ActiveExercise) => void;
  onAddSet: (exercise: ActiveExercise) => void;
  onAddExercise: () => void;
  onReduce: () => void;
  onFinish: () => void;
  onClose: () => void;
}) {
  const { done, total } = sessionProgress(workout.exercises);
  const action =
    "h-14 rounded-2xl bg-white/[0.07] px-2 text-[15px] font-semibold active:bg-white/15";
  return (
    <Sheet title={workout.name} onClose={onClose}>
      <div className="flex items-center justify-between text-[15px] text-muted-foreground">
        <p>
          {done} série{done > 1 ? "s" : ""} sur {total}
        </p>
        <WorkoutTimer createdAt={workout.created_at} />
      </div>

      <ul className="mt-3">
        {workout.exercises.map((exercise) => {
          const progress = sessionProgress([exercise]);
          const isDone = progress.total > 0 && progress.done === progress.total;
          return (
            <li
              key={exercise.id}
              className={cn(
                "flex items-center gap-1 rounded-2xl",
                exercise.id === currentId && "bg-white/[0.07]",
              )}
            >
              <button
                type="button"
                onClick={() => onJump(exercise)}
                disabled={isDone || progress.total === 0}
                className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-2 text-left active:bg-white/10"
              >
                <span
                  className={cn(
                    "min-w-0 flex-1 text-[16px] font-semibold leading-5",
                    isDone && "text-muted-foreground",
                  )}
                >
                  {exercise.name}
                </span>
                {isDone ? (
                  <Check aria-label="Fait" className="h-5 w-5 text-primary-glow" strokeWidth={3} />
                ) : (
                  <span className="shrink-0 text-[14px] tabular-nums text-muted-foreground">
                    {progress.done} sur {progress.total}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onAddSet(exercise)}
                aria-label={`Une série de plus : ${exercise.name}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-muted-foreground active:bg-white/10"
              >
                <Plus aria-hidden className="h-5 w-5" />
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" onClick={onAddExercise} className={action}>
          Ajouter un exercice
        </button>
        <button type="button" onClick={onReduce} className={action}>
          Vue en liste
        </button>
      </div>
      <button
        type="button"
        onClick={onFinish}
        className="mt-2 h-14 w-full rounded-2xl text-[15px] font-semibold text-muted-foreground active:bg-white/5"
      >
        Finir la séance
      </button>
    </Sheet>
  );
}
