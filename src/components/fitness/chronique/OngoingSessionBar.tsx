import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { ActiveWorkout } from "@/hooks/use-fitness";

/** Dans les Chroniques pendant une séance : elle continue, et la voici d'un toucher. */
export function OngoingSessionBar({ workout }: { workout: ActiveWorkout }) {
  const sets = workout.exercises.flatMap((exercise) => exercise.exercise_sets);
  const done = sets.filter((set) => set.completed).length;
  return (
    <Link
      to="/seances"
      className="mb-4 flex min-h-14 items-center gap-3 rounded-2xl bg-primary-bright px-4 py-2 text-background active:scale-[0.99]"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] font-semibold leading-4">Séance en cours</span>
        <span className="block truncate text-[15px] font-bold leading-5">{workout.name}</span>
      </span>
      <span className="shrink-0 font-card text-[21px] font-extrabold leading-none">
        {done}/{sets.length}
      </span>
      <ChevronRight aria-hidden className="h-4 w-4 shrink-0" />
    </Link>
  );
}
