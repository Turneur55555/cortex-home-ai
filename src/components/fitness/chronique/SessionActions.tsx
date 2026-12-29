import { useState } from "react";
import {
  CalendarClock,
  ClipboardList,
  History,
  MoreHorizontal,
  Pencil,
  Repeat,
  Sparkles,
  Trash2,
} from "lucide-react";
import { EditWorkoutScheduleModal } from "@/components/fitness/EditWorkoutScheduleModal";
import { StoredWorkoutAnalysisSheet } from "@/components/fitness/StoredWorkoutAnalysisSheet";
import { OneFieldForm } from "@/components/profile/OneFieldForm";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DragSheet } from "@/components/shared/DragSheet";
import { Row, Rows } from "@/components/shared/Rows";
import { useDeleteWorkout, useUpdateWorkoutName } from "@/hooks/use-fitness";
import { useWorkoutAnalysisIndex } from "@/hooks/useWorkoutAnalyses";

type Panel = "menu" | "name" | "schedule" | "analysis" | "delete";

/** Les gestes de copie : une séance de musculation seulement, un cours se note d'un toucher. */
export interface SessionCopies {
  onRepeatLive: () => void;
  onSaveAsTemplate: () => void;
  onLogAgain: () => void;
}

/** « … » d'une séance : la refaire, la garder, la corriger, l'effacer. */
export function SessionActions({
  workout,
  copies,
  onDeleted,
}: {
  workout: { id: string; name: string; date: string; duration_minutes: number | null };
  copies: SessionCopies | null;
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
          {copies && (
            <Rows>
              <Row
                icon={Repeat}
                title="Refaire en direct"
                detail="Mêmes exercices, mêmes charges"
                onClick={then(copies.onRepeatLive)}
              />
              <Row
                icon={ClipboardList}
                title="En faire un modèle"
                detail="Pour la relancer d'un toucher"
                onClick={then(copies.onSaveAsTemplate)}
              />
              <Row
                icon={History}
                title="La noter après coup"
                detail="Une séance identique, déjà faite"
                onClick={then(copies.onLogAgain)}
              />
            </Rows>
          )}
          <Rows>
            {analyses?.has(workout.id) && (
              <Row icon={Sparkles} title="Revoir le bilan" onClick={() => setPanel("analysis")} />
            )}
            <Row icon={Pencil} title="Renommer" onClick={() => setPanel("name")} />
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
          variant={copies ? "muscu" : "generic"}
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
