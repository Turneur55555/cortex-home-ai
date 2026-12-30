import { useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { DragSheet } from "@/components/shared/DragSheet";
import { CHOICE_OFF, CHOICE_ON, MAIN_BUTTON } from "@/components/shared/noteStyles";
import type { TrainingSession } from "@/hooks/use-fitness";
import { restUntil, type CoachCard } from "@/lib/fitness/coachCards";
import {
  GYM_EQUIPMENT,
  MINUTE_CHOICES,
  MUSCLE_CHOICES,
  isAtHome,
  type CoachRequest,
} from "@/lib/fitness/coachRequest";
import { GYMS } from "@/lib/fitness/config";
import type { MuscleId } from "@/lib/fitness/muscleMapping";
import type { MuscleRecovery } from "@/lib/fitness/recovery";
import { describeMinutes } from "@/lib/fitness/weeklyReport";
import { cn } from "@/lib/utils";
import { SheetFooter } from "./SessionList";

/**
 * « Dis-moi ce que tu veux » : les quatre questions du coach sur une seule feuille. La séance composée revient en
 * première carte, aux charges de la dernière fois.
 */
export function RequestSheet({
  open,
  workouts,
  recoveryMap,
  onComposed,
  onClose,
}: {
  open: boolean;
  workouts: TrainingSession[];
  recoveryMap: ReadonlyMap<MuscleId, MuscleRecovery>;
  onComposed: (card: CoachCard<never>) => void;
  onClose: () => void;
}) {
  const [request, setRequest] = useState<CoachRequest>(() => ({
    muscles: [],
    minutes: 45,
    gym:
      workouts.map(({ gym_location }) => gym_location).find((gym) => isKnownGym(gym)) ??
      "Keep Cool",
    equipment: "salle complète",
  }));
  const change = (part: Partial<CoachRequest>) => setRequest((asked) => ({ ...asked, ...part }));
  const compose = useMutation({
    // Le moteur du profil d'entraînement ne se charge qu'ici : composer demande de toute façon le réseau.
    mutationFn: async () => {
      const { composeSession } = await import("@/lib/fitness/engines/composeSession");
      return composeSession(request, workouts);
    },
    onSuccess: onComposed,
    onError: (error: Error) => toast.error(error.message),
  });

  const { muscles } = request;
  const now = new Date();
  const resting = MUSCLE_CHOICES.filter(({ id }) => muscles.includes(id)).flatMap((choice) => {
    const until = restUntil(choice.muscles, recoveryMap, now);
    return until ? [`${choice.label.toLowerCase()} jusqu'à ${until}`] : [];
  });

  return (
    <DragSheet
      open={open}
      title="Sur mesure"
      subtitle="Composée par l'IA, à tes charges. Il faut du réseau."
      onClose={onClose}
    >
      <Question title="Quels muscles ?" columns="grid-cols-4">
        {MUSCLE_CHOICES.map(({ id, label, ready, muscles: worked }) => {
          const until = restUntil(worked, recoveryMap, now);
          return (
            <Choice
              key={id}
              chosen={muscles.includes(id)}
              onClick={() =>
                change({
                  muscles: muscles.includes(id)
                    ? muscles.filter((other) => other !== id)
                    : [...muscles, id],
                })
              }
            >
              {label}
              <span
                className={cn(
                  "block text-[12px] font-medium leading-tight",
                  until && !muscles.includes(id) ? "text-warning" : "opacity-75",
                )}
              >
                {until ?? ready}
              </span>
            </Choice>
          );
        })}
      </Question>
      {resting.length > 0 && (
        <p className="mt-2 text-[13.5px] leading-snug text-warning">
          Encore au repos : {resting.join(", ")}.
        </p>
      )}

      <Question title="Combien de temps ?" columns="grid-cols-5">
        {MINUTE_CHOICES.map((minutes) => (
          <Choice
            key={minutes}
            chosen={request.minutes === minutes}
            onClick={() => change({ minutes })}
          >
            {describeMinutes(minutes)}
          </Choice>
        ))}
      </Question>

      <Question title="Où ?" columns="grid-cols-2">
        {GYMS.map((gym) => (
          <Choice key={gym} chosen={request.gym === gym} onClick={() => change({ gym })}>
            {gym}
          </Choice>
        ))}
      </Question>

      {!isAtHome(request) && (
        <Question title="Avec quoi ?" columns="grid-cols-2">
          {GYM_EQUIPMENT.map(({ value, label }) => (
            <Choice
              key={value}
              chosen={request.equipment === value}
              onClick={() => change({ equipment: value })}
            >
              {label}
            </Choice>
          ))}
        </Question>
      )}

      <SheetFooter>
        <button
          type="button"
          disabled={muscles.length === 0 || compose.isPending}
          onClick={() => compose.mutate()}
          className={cn(MAIN_BUTTON, "h-[56px] w-full gap-2 text-[16px]")}
        >
          {compose.isPending && <Loader2 aria-hidden className="h-5 w-5 animate-spin" />}
          {compose.isPending
            ? "Je compose…"
            : muscles.length === 0
              ? "Choisis au moins un muscle"
              : "Compose ma séance"}
        </button>
      </SheetFooter>
    </DragSheet>
  );
}

const isKnownGym = (gym: string | null) => (GYMS as readonly (string | null)[]).includes(gym);

function Question({
  title,
  columns,
  children,
}: {
  title: string;
  columns: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="mt-5 first:mt-0">
      <legend className="mb-2 text-[14.5px] font-bold">{title}</legend>
      <div className={cn("grid gap-1.5", columns)}>{children}</div>
    </fieldset>
  );
}

function Choice({
  chosen,
  onClick,
  children,
}: {
  chosen: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onClick}
      className={cn(
        "min-h-12 rounded-2xl px-1 text-[14px] font-semibold leading-tight active:scale-[0.98]",
        chosen ? CHOICE_ON : CHOICE_OFF,
      )}
    >
      {children}
    </button>
  );
}
