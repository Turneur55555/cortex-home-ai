import { useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { B, Step } from "@/components/profile/ShortcutStep";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useScanLink } from "@/hooks/useScanLink";
import { writtenMoment } from "@/lib/dates";
import { scanShortcutPrompt } from "@/lib/health/scanShortcut";

const copy = (text: string, done: string) =>
  navigator.clipboard.writeText(text).then(
    () => toast.success(done),
    () => toast.error("Copie refusée par l'iPhone. Réessaie."),
  );

/**
 * Le contenu de « Scans par raccourci » (Réglages) : l'iPhone ne propose pas Icortex dans sa feuille de
 * partage, un raccourci s'en charge. L'app Raccourcis le construit à partir d'un texte à coller.
 */
export function ScanLinkCard() {
  const { isLoading, isSet, last, address, create, remove } = useScanLink();
  const [confirming, setConfirming] = useState(false);

  if (isLoading) return <Skeleton className="mb-4 h-24 w-full rounded-3xl" aria-busy="true" />;

  return (
    <section aria-label="Scans par raccourci" className="pb-4">
      <div role="status">
        <h3 className="text-base font-bold leading-snug">
          {last
            ? `Dernier envoi le ${writtenMoment(last.last_received_at!)}`
            : "Partage le PDF, c'est rangé"}
        </h3>
        <p className={`mt-0.5 ${SOFT_TEXT}`}>
          {last?.last_message ??
            "Depuis Mail ou Fichiers, sans ouvrir Icortex. Deux minutes à régler, une seule fois."}
        </p>
      </div>

      {address ? (
        <ol className="mt-4 flex flex-col gap-3.5">
          <Step n={1} title="Copie le prompt">
            Ton adresse personnelle est dedans : garde-le pour toi.
            <button
              type="button"
              onClick={() => void copy(scanShortcutPrompt(address), "Prompt copié")}
              className={`${MAIN_BUTTON} mt-2 w-full gap-2`}
            >
              <Copy aria-hidden className="h-4 w-4" />
              Copier le prompt
            </button>
          </Step>
          <Step n={2} title="Colle-le dans Raccourcis">
            Touche <B>+</B>, puis <B>Décrire un raccourci</B>. Dans l'action créée, le corps de la
            requête doit être <B>Fichier</B>.
            <a href="shortcuts://create-shortcut" className={`${SOFT_BUTTON} mt-2 w-full`}>
              Ouvrir Raccourcis
            </a>
          </Step>
          <Step n={3} title="Essaie">
            Ouvre le PDF d'un scan, touche <B>Partager</B>, puis <B>Scan vers Icortex</B>. La
            première fois, réponds <B>Toujours autoriser</B>.
          </Step>
        </ol>
      ) : (
        <>
          <button
            type="button"
            disabled={create.isPending}
            onClick={() => create.mutate()}
            className={`${MAIN_BUTTON} mt-3 w-full`}
          >
            {isSet ? "Régler aussi cet appareil" : "Commencer"}
          </button>
          {isSet && (
            <p className={`mt-2 ${SOFT_TEXT}`}>Le raccourci déjà installé continue de marcher.</p>
          )}
        </>
      )}

      {isSet && (
        <button
          type="button"
          disabled={remove.isPending}
          onClick={() => {
            if (confirming) remove.mutate();
            setConfirming(!confirming);
          }}
          className="mt-3 min-h-[44px] text-xs font-semibold text-[#a9a9b8] underline"
        >
          {confirming ? "Confirmer : aucun raccourci ne marchera plus" : "Couper la réception"}
        </button>
      )}
    </section>
  );
}
