import { useState } from "react";
import { Maximize2, X } from "lucide-react";
import { Portal } from "@/components/Portal";
import { DragSheet } from "@/components/shared/DragSheet";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import type { ExerciseCatalogEntry } from "@/hooks/useExerciseCatalogEntry";

/** « Le geste » : le mouvement, ses étapes, ses autres noms. Aucune consigne n'est inventée. */
export function GestureSheet({
  open,
  picture,
  credit,
  steps,
  entry,
  onClose,
}: {
  open: boolean;
  picture: string | null;
  /** L'auteur de l'image se cite en plein écran (licence de la bibliothèque). */
  credit: string | null;
  steps: readonly string[];
  entry: ExerciseCatalogEntry | null;
  onClose: () => void;
}) {
  const [isLarge, setIsLarge] = useState(false);
  const kind = [entry?.category, entry?.equipment].filter(Boolean).join(", ");
  return (
    <DragSheet above open={open} title="Le geste" subtitle={kind || undefined} onClose={onClose}>
      <div className="flex flex-col gap-4 pb-4">
        {picture && (
          <button
            type="button"
            aria-label="Voir en plein écran"
            onClick={() => setIsLarge(true)}
            className="relative overflow-hidden rounded-3xl bg-white"
          >
            <img
              src={picture}
              alt=""
              className="mx-auto max-h-[300px] w-full object-contain brightness-105"
            />
            <span className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white">
              <Maximize2 aria-hidden className="h-4 w-4" />
            </span>
          </button>
        )}
        {steps.length > 0 ? (
          <ol className="flex flex-col gap-3">
            {steps.map((step, index) => (
              <li key={step} className="flex gap-3">
                <span
                  aria-hidden
                  className="w-5 shrink-0 text-center font-card text-[27px] font-extrabold leading-[24px] text-primary-glow"
                >
                  {index + 1}
                </span>
                <span className="text-[15.5px] leading-[1.42]">{step}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={SOFT_TEXT}>Aucune consigne écrite pour cet exercice.</p>
        )}
        {entry?.description && (
          <p className="whitespace-pre-line text-[14px] leading-relaxed text-[#c3c3cf]">
            {entry.description}
          </p>
        )}
        {entry && entry.aliases.length > 0 && (
          <p className={SOFT_TEXT}>Aussi appelé : {entry.aliases.join(", ")}</p>
        )}
      </div>

      {isLarge && picture && (
        <Portal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Le geste en plein écran"
            className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-white"
            onClick={(event) => {
              event.stopPropagation();
              setIsLarge(false);
            }}
          >
            <img
              src={picture}
              alt=""
              className="max-h-[82dvh] w-full object-contain brightness-105"
            />
            {credit && <p className="px-6 pt-3 text-center text-[11px] text-black/55">{credit}</p>}
            <button
              type="button"
              aria-label="Fermer"
              className="absolute right-4 top-[max(1rem,calc(env(safe-area-inset-top)+0.375rem))] flex h-11 w-11 items-center justify-center rounded-full bg-black/70 text-white"
            >
              <X aria-hidden className="h-5 w-5" />
            </button>
          </div>
        </Portal>
      )}
    </DragSheet>
  );
}
