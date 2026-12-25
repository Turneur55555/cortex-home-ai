import { ConfirmDialog } from "@/components/shared/ConfirmDialog";

/** « Refaire en live » : une séance active démarre aussitôt, d'où la confirmation. */
export function RepeatLiveConfirmDialog({
  workoutName,
  onConfirm,
  onCancel,
}: {
  workoutName: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ConfirmDialog
      title={`Refaire « ${workoutName} » en live ?`}
      message="Une séance active démarre immédiatement, pré-remplie avec les exercices de cette séance."
      confirmLabel="Refaire"
      destructive={false}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
