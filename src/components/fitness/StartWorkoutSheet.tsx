import { useState } from "react";
import { Field, Sheet, SubmitButton } from "@/components/shared/FormComponents";
import { GymChoice } from "@/components/fitness/GymChoice";
import { useStartWorkout, useTrainingHistory } from "@/hooks/use-fitness";
import { useLocalToday } from "@/hooks/useLocalToday";
import { defaultWorkoutName } from "@/lib/fitness/config";
import { usualGym } from "@/lib/fitness/gym";

/** Une séance vide, à remplir au fil des exercices. */
export function StartWorkoutSheet({
  onClose,
  onStarted,
}: {
  onClose: () => void;
  onStarted: () => void;
}) {
  const start = useStartWorkout();
  const [name, setName] = useState(defaultWorkoutName);
  const { data: workouts } = useTrainingHistory();
  const today = useLocalToday();
  const [chosen, setChosen] = useState<string | null>(null);
  const gym = chosen ?? usualGym(workouts ?? [], name, today);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || start.isPending) return;
    try {
      await start.mutateAsync({ name: name.trim(), gym_location: gym });
    } catch {
      return; // la mutation a déjà affiché son erreur
    }
    onClose();
    onStarted();
  };

  return (
    <Sheet title="Séance libre" onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field id="free-session-name" label="Son nom" value={name} onChange={setName} required />
        <div>
          <p className="mb-1.5 text-[13px] leading-snug text-[#c3c3cf]">Où ?</p>
          <GymChoice gym={gym} onChoose={setChosen} />
        </div>
        <SubmitButton pending={start.isPending} disabled={!name.trim()}>
          Démarrer la séance
        </SubmitButton>
      </form>
    </Sheet>
  );
}
