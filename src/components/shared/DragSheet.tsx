import type { ReactNode } from "react";
import { AnimatePresence, motion, useDragControls } from "framer-motion";
import { X } from "lucide-react";
import { Portal } from "@/components/Portal";
import { cn } from "@/lib/utils";

const TRANSITION = { duration: 0.28, ease: [0.16, 1, 0.3, 1] } as const;
const BOTTOM_MARGIN = "(0.75rem + env(safe-area-inset-bottom))";

/** Feuille du bas : elle se ferme en la tirant, en touchant le fond, ou avec la croix. */
export function DragSheet({
  open,
  title,
  subtitle,
  action,
  above = false,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  /** Un bouton, à gauche de la croix. */
  action?: ReactNode;
  /** Ouverte depuis la fiche d'un exercice, elle-même au-dessus du catalogue. */
  above?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dragControls = useDragControls();
  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={TRANSITION}
              className={cn("fixed inset-0 bg-black/65", above ? "z-[66]" : "z-40")}
              onClick={(event) => {
                // Un clic traverse les portails React : il ne ferme que cette feuille.
                event.stopPropagation();
                onClose();
              }}
            />
            <motion.div
              key="sheet"
              role="dialog"
              aria-modal="true"
              aria-label={title}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={TRANSITION}
              drag="y"
              dragControls={dragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.5 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 120 || info.velocity.y > 600) onClose();
              }}
              // Posée sur le clavier de l'iPhone, qui recouvre la page (voir keyboardInset.ts).
              className={cn(
                "fixed inset-x-0 bottom-[var(--keyboard-inset,0px)] mx-auto flex max-h-[calc(85dvh_-_var(--keyboard-inset,0px))] w-full max-w-[430px] flex-col rounded-t-3xl border-t border-white/[0.12] bg-[#121118] shadow-elevated",
                above ? "z-[67]" : "z-50",
              )}
            >
              <div
                className="flex shrink-0 cursor-grab touch-none flex-col items-center px-5 pb-3 pt-3 active:cursor-grabbing"
                onPointerDown={(e) => dragControls.start(e)}
              >
                <span className="h-1.5 w-10 rounded-full bg-white/[0.16]" />
                <div className="mt-2 flex w-full items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-card text-[38px] font-extrabold leading-[38px]">{title}</h2>
                    {subtitle && (
                      <p className="mt-1 text-sm leading-5 text-[#c3c3cf]">{subtitle}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {action}
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Fermer"
                      className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.09] active:scale-95"
                    >
                      <X aria-hidden className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
              <div
                className="flex-1 overflow-y-auto overscroll-contain px-5"
                style={{ paddingBottom: `calc${BOTTOM_MARGIN}` }}
              >
                {children}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </Portal>
  );
}

/** Le bouton d'une longue feuille reste sous le pouce ; la liste s'éteint avant de passer dessous. */
export function SheetFooter({ children }: { children: ReactNode }) {
  return (
    <div
      className="sticky -mx-5 bg-[linear-gradient(transparent,#121118_20px)] px-5 pt-6"
      // La feuille garde une marge en bas : sans la couvrir, la liste repasse sous le bouton.
      style={{ bottom: `calc(-1 * ${BOTTOM_MARGIN})`, paddingBottom: `calc${BOTTOM_MARGIN}` }}
    >
      {children}
    </div>
  );
}
