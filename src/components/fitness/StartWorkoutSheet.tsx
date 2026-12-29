import { useState } from "react";
import { Field, Sheet, SubmitButton } from "@/components/shared/FormComponents";
import { useStartWorkout } from "@/hooks/use-fitness";
import { GYMS, defaultWorkoutName } from "@/lib/fitness/config";
import { cn } from "@/lib/utils";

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
  const [gym, setGym] = useState<string>("Keep Cool");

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
          <div className="grid grid-cols-2 gap-2">
            {GYMS.map((place) => (
              <button
                key={place}
                type="button"
                aria-pressed={gym === place}
                onClick={() => setGym(place)}
                className={cn(
                  "min-h-12 rounded-2xl px-3 text-[14px] font-semibold",
                  gym === place ? "bg-primary-glow text-[#191204]" : "bg-white/[0.07]",
                )}
              >
                {place}
              </button>
            ))}
          </div>
        </div>
        <SubmitButton pending={start.isPending} disabled={!name.trim()}>
          Démarrer la séance
        </SubmitButton>
      </form>
    </Sheet>
  );
}
