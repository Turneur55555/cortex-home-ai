import { Loader2 } from "lucide-react";
import { Portal } from "@/components/Portal";

/** Demande de confirmation : un titre, une phrase, Annuler et l'action. */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel = "Annuler",
  destructive = true,
  pending = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Bouton rouge pour une action qui efface des données. */
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Portal>
      <div
        className="fixed inset-0 z-[75] flex items-end justify-center bg-black/50 backdrop-blur-sm"
        onClick={(e) => {
          // Un clic traverse les portails React : sans cela, il fermerait aussi la feuille du dessous.
          e.stopPropagation();
          onCancel();
        }}
      >
        <div
          role="alertdialog"
          aria-label={title}
          className="mb-20 w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-elevated"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="mb-1 text-sm font-semibold">{title}</p>
          <p className="mb-4 text-xs text-muted-foreground">{message}</p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={pending}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold disabled:opacity-60 ${
                destructive
                  ? "bg-destructive text-white"
                  : "bg-gradient-primary text-primary-foreground"
              }`}
            >
              {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
