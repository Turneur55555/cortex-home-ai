import { useMemo } from "react";
import { motion } from "framer-motion";
import { Loader2, Share2 } from "lucide-react";
import { Portal } from "@/components/Portal";
import { SessionShareCard } from "@/components/fitness/session/SessionShareCard";
import {
  EXPORT_HEIGHT,
  EXPORT_WIDTH,
  ShareExportFrame,
  SharePreview,
} from "@/components/share/ShareExportFrame";
import { useShareImage } from "@/components/share/useShareImage";
import { sessionShareFacts, type ShareableSession } from "@/lib/fitness/sessionShare";
import { sessionShareCopy } from "@/lib/share/shareCopy";
import { cn } from "@/lib/utils";

const EASE = [0.22, 1, 0.36, 1] as const;
const BUTTON =
  "flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-semibold active:scale-[0.98] disabled:opacity-60";
const GOLD = "bg-gradient-primary text-primary-foreground shadow-glow";
const SOFT = "border border-white/15 bg-white/[0.06] text-white";

/**
 * L'image d'une séance, et son bouton « Partager » : le second écran de la fin de séance (`isEnd`), et
 * « Partager la séance » dans le menu d'une séance passée.
 *
 * On capture UNIQUEMENT un nœud dédié 9:16 (1080×1920 après pixelRatio 2), rendu hors écran — jamais une capture
 * de l'écran. Repli en téléchargement si le partage natif de fichiers est indisponible
 * (`lib/share/shareImage.ts`).
 */
export function SessionRecapScreen({
  session,
  isEnd = false,
  onClose,
}: {
  session: ShareableSession;
  isEnd?: boolean;
  onClose: () => void;
}) {
  const { exportRef, busy, run } = useShareImage();
  const facts = useMemo(() => sessionShareFacts(session), [session]);
  const share = () =>
    void run({ ...sessionShareCopy(facts), width: EXPORT_WIDTH, height: EXPORT_HEIGHT });

  return (
    <Portal>
      <div className="fixed inset-0 z-[60] overflow-y-auto bg-black/85 backdrop-blur-sm">
        <div
          className="flex min-h-full items-center justify-center px-4"
          style={{
            paddingTop: "max(1rem, env(safe-area-inset-top))",
            paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Image de la séance ${facts.name}`}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="w-full max-w-sm"
          >
            <SharePreview>
              <SessionShareCard facts={facts} />
            </SharePreview>

            {/* Le bouton doré est à droite : terminer en fin de séance, partager quand on est venu pour ça. */}
            <div className={cn("mt-4 flex gap-3", !isEnd && "flex-row-reverse")}>
              <button
                type="button"
                onClick={share}
                disabled={busy !== null}
                className={cn(BUTTON, isEnd ? SOFT : GOLD)}
              >
                {busy !== null ? (
                  <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                ) : (
                  <Share2 aria-hidden className="h-4 w-4" />
                )}
                Partager
              </button>
              <button type="button" onClick={onClose} className={cn(BUTTON, isEnd ? GOLD : SOFT)}>
                {isEnd ? "Terminer" : "Fermer"}
              </button>
            </div>
          </motion.div>
        </div>

        <ShareExportFrame exportRef={exportRef}>
          <SessionShareCard facts={facts} />
        </ShareExportFrame>
      </div>
    </Portal>
  );
}
