import { GymChoice } from "@/components/fitness/GymChoice";
import { DragSheet } from "@/components/shared/DragSheet";
import { useUpdateWorkoutGym } from "@/hooks/use-fitness";
import { knownGym } from "@/lib/fitness/gym";

/** Dire où une séance a été faite, ou le corriger. La suivante du même nom s'en souvient (`lib/fitness/gym.ts`). */
export function GymSheet({
  open,
  workout,
  onClose,
}: {
  open: boolean;
  workout: { id: string; gym_location: string | null };
  onClose: () => void;
}) {
  const update = useUpdateWorkoutGym();
  const gym = knownGym(workout.gym_location);
  return (
    <DragSheet
      open={open}
      title="Où ?"
      subtitle="Tes prochaines séances s'en souviendront."
      onClose={onClose}
    >
      <div className="pb-4">
        <GymChoice
          gym={gym}
          onChoose={(chosen) => {
            if (chosen !== gym) update.mutate({ id: workout.id, gym: chosen });
            onClose();
          }}
        />
      </div>
    </DragSheet>
  );
}
