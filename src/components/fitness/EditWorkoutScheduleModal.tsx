import { useState } from "react";
import { Field, Sheet, SubmitButton } from "@/components/shared/FormComponents";
import { useUpdateWorkoutSchedule } from "@/hooks/use-fitness";
import { useLocalToday } from "@/hooks/useLocalToday";
import {
  MAX_PLAUSIBLE_SESSION_MINUTES,
  isValidWorkoutDurationMinutes,
} from "@/lib/fitness/sessionDuration";

/**
 * Corriger la date ou la durée d'une séance finie (187 minutes notées au lieu de 62, la veille au lieu du jour).
 * Ses exercices et ses séries ne bougent pas. Une durée inconnue peut le rester : seule la date se corrige alors.
 */
export function EditWorkoutScheduleModal({
  workoutId,
  currentDate,
  currentDurationMinutes,
  onClose,
}: {
  workoutId: string;
  /** Date enregistrée (`yyyy-MM-dd`). */
  currentDate: string;
  currentDurationMinutes: number | null;
  onClose: () => void;
}) {
  const update = useUpdateWorkoutSchedule();
  const today = useLocalToday();
  const [date, setDate] = useState(currentDate);
  const [duration, setDuration] = useState(String(currentDurationMinutes ?? ""));

  const minutes = duration.trim() === "" ? null : Number(duration);
  const dateError = date > today ? "Une séance finie ne peut pas être à venir." : null;
  const durationError =
    minutes === null
      ? currentDurationMinutes === null
        ? null
        : "Indique sa durée."
      : isValidWorkoutDurationMinutes(minutes)
        ? null
        : `Des minutes entières, de 1 à ${MAX_PLAUSIBLE_SESSION_MINUTES}.`;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!date || dateError || durationError || update.isPending) return;
    try {
      await update.mutateAsync({ id: workoutId, date, durationMinutes: minutes });
    } catch {
      return; // La mutation a déjà affiché son erreur.
    }
    onClose();
  };

  return (
    <Sheet title="Date et durée" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <Field
            id="workout-date"
            label="Quel jour ?"
            type="date"
            max={today}
            value={date}
            onChange={setDate}
          />
          <FieldError message={dateError} />
        </div>
        <div>
          <Field
            id="workout-duration"
            label="Combien de minutes ?"
            inputMode="numeric"
            value={duration}
            onChange={(text) => setDuration(text.replace(/\D/g, "").slice(0, 3))}
            placeholder={currentDurationMinutes === null ? "Inconnue" : "62"}
          />
          <FieldError message={durationError} />
        </div>
        <SubmitButton
          pending={update.isPending}
          disabled={!date || dateError !== null || durationError !== null}
        >
          Enregistrer
        </SubmitButton>
      </form>
    </Sheet>
  );
}

const FieldError = ({ message }: { message: string | null }) =>
  message && (
    <p role="alert" className="mt-1.5 text-[13px] font-semibold text-destructive">
      {message}
    </p>
  );
