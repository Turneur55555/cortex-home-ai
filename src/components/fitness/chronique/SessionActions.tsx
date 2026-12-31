import { useState } from "react";
import {
  CalendarClock,
  ClipboardList,
  History,
  MapPin,
  MoreHorizontal,
  Pencil,
  Repeat,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
} from "lucide-react";
import { GymSheet } from "@/components/fitness/chronique/GymSheet";
import { EditWorkoutScheduleModal } from "@/components/fitness/EditWorkoutScheduleModal";
import { StoredWorkoutAnalysisSheet } from "@/components/fitness/StoredWorkoutAnalysisSheet";
import { OneFieldForm } from "@/components/profile/OneFieldForm";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DragSheet } from "@/components/shared/DragSheet";
import { Row, Rows } from "@/components/shared/Rows";
import { useDeleteWorkout, useUpdateWorkoutName } from "@/hooks/use-fitness";
import { useWorkoutAnalysisIndex } from "@/hooks/useWorkoutAnalyses";
import { knownGym } from "@/lib/fitness/gym";

type Panel = "menu" | "name" | "gym" | "schedule" | "analysis" | "delete";

/**
 * Les gestes d'une séance de musculation ; un cours se note d'un toucher. `null` : pas possible en ce moment
 * (une autre séance est en cours, elle n'a aucune série, elle n'est pas d'aujourd'hui).
 */
export interface SessionGestures {
  /** La rouvrir là où elle en était. */
  onResume: (() => void) | null;
  onShare: (() => void) | null;
  onRepeatLive: (() => void) | null;
  onSaveAsTemplate: (() => void) | null;
  onLogAgain: (() => void) | null;
}

/** « … » d'une séance : la reprendre, la partager, la refaire, la garder, la corriger, l'effacer. */
export function SessionActions({
  workout,
  gestures,
  onDeleted,
}: {
  workout: {
    id: string;
    name: string;
    date: string;
    duration_minutes: number | null;
    gym_location: string | null;
  };
  gestures: SessionGestures | null;
  onDeleted: () => void;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  const rename = useUpdateWorkoutName();
  const remove = useDeleteWorkout();
  const { data: analyses } = useWorkoutAnalysisIndex();
  const name = workout.name.trim() || "Séance";

  /** Referme le menu, puis agit : deux feuilles l'une sur l'autre se disputeraient les appuis. */
  const then = (action: () => void) => () => {
    close();
    action();
  };

  return (
    <>
      <button
        type="button"
        aria-label="Options de la séance"
        onClick={() => setPanel("menu")}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.11] active:scale-95"
      >
        <MoreHorizontal aria-hidden className="h-[22px] w-[22px]" />
      </button>

      <DragSheet open={panel === "menu"} title={name} onClose={close}>
        <div className="flex flex-col gap-3 pb-4">
          {(gestures?.onResume || gestures?.onShare) && (
            <Rows>
              {gestures.onResume && (
                <Row
                  icon={Undo2}
                  title="Reprendre la séance"
                  detail="Fermée trop tôt ? Elle repart où tu en étais"
                  onClick={then(gestures.onResume)}
                />
              )}
              {gestures.onShare && (
                <Row
                  icon={Share2}
                  title="Partager la séance"
                  detail="En image, prête à envoyer"
                  onClick={then(gestures.onShare)}
                />
              )}
            </Rows>
          )}
          {(gestures?.onRepeatLive || gestures?.onSaveAsTemplate || gestures?.onLogAgain) && (
            <Rows>
              {gestures.onRepeatLive && (
                <Row
                  icon={Repeat}
                  title="Refaire en direct"
                  detail="Mêmes exercices, mêmes charges"
                  onClick={then(gestures.onRepeatLive)}
                />
              )}
              {gestures.onSaveAsTemplate && (
                <Row
                  icon={ClipboardList}
                  title="En faire un modèle"
                  detail="Pour la relancer d'un toucher"
                  onClick={then(gestures.onSaveAsTemplate)}
                />
              )}
              {gestures.onLogAgain && (
                <Row
                  icon={History}
                  title="La noter après coup"
                  detail="Une séance identique, déjà faite"
                  onClick={then(gestures.onLogAgain)}
                />
              )}
            </Rows>
          )}
          <Rows>
            {analyses?.has(workout.id) && (
              <Row icon={Sparkles} title="Revoir le bilan" onClick={() => setPanel("analysis")} />
            )}
            <Row icon={Pencil} title="Renommer" onClick={() => setPanel("name")} />
            {gestures && (
              <Row
                icon={MapPin}
                title={knownGym(workout.gym_location) ? "Changer la salle" : "Ajouter la salle"}
                detail={knownGym(workout.gym_location) ?? undefined}
                onClick={() => setPanel("gym")}
              />
            )}
            <Row
              icon={CalendarClock}
              title="Corriger la date ou la durée"
              onClick={() => setPanel("schedule")}
            />
            <Row
              icon={Trash2}
              title="Supprimer la séance"
              danger
              onClick={() => setPanel("delete")}
            />
          </Rows>
        </div>
      </DragSheet>

      <DragSheet open={panel === "name"} title="Renommer" onClose={close}>
        <OneFieldForm
          label="Nom de la séance"
          initial={workout.name}
          maxLength={80}
          check={(text) => (text ? null : "Écris un nom.")}
          onSave={async (text) => {
            await rename.mutateAsync({ id: workout.id, name: text });
            close();
          }}
        />
      </DragSheet>

      <GymSheet open={panel === "gym"} workout={workout} onClose={close} />

      {panel === "schedule" && (
        <EditWorkoutScheduleModal
          workoutId={workout.id}
          currentDate={workout.date}
          currentDurationMinutes={workout.duration_minutes}
          onClose={close}
        />
      )}
      {panel === "analysis" && (
        <StoredWorkoutAnalysisSheet
          workoutId={workout.id}
          workoutName={name}
          variant={gestures ? "muscu" : "generic"}
          onClose={close}
        />
      )}
      {panel === "delete" && (
        <ConfirmDialog
          title={`Supprimer « ${name} » ?`}
          message="La séance et ses séries seront effacées. C'est définitif."
          confirmLabel="Supprimer"
          pending={remove.isPending}
          onConfirm={() => {
            remove.mutate(workout.id, { onSuccess: onDeleted });
            close();
          }}
          onCancel={close}
        />
      )}
    </>
  );
}
