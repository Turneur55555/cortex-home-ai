import { Loader2 } from "lucide-react";
import { Portal } from "@/components/Portal";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { cn } from "@/lib/utils";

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
        className="fixed inset-0 z-[75] flex items-end justify-center bg-black/65 px-4"
        onClick={(e) => {
          // Un clic traverse les portails React : sans cela, il fermerait aussi la feuille du dessous.
          e.stopPropagation();
          onCancel();
        }}
      >
        <div
          role="alertdialog"
          aria-label={title}
          className="mb-[calc(1.25rem+env(safe-area-inset-bottom))] w-full max-w-sm rounded-3xl border border-white/[0.12] bg-[#1b1a23] p-5 shadow-elevated"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="text-[17px] font-extrabold leading-snug">{title}</p>
          <p className={`mt-1.5 ${SOFT_TEXT}`}>{message}</p>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={onCancel} className={cn(SOFT_BUTTON, "flex-1")}>
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={pending}
              className={cn(
                destructive ? [SOFT_BUTTON, "bg-destructive text-white"] : MAIN_BUTTON,
                "flex-1 gap-1.5",
              )}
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
