import { PromptShortcutCard } from "@/components/profile/PromptShortcutCard";
import { B } from "@/components/profile/ShortcutStep";
import { useShortcutLink } from "@/hooks/useShortcutLink";
import { scanShortcutPrompt } from "@/lib/health/scanShortcut";

/**
 * Le contenu de « Scans par raccourci » (Réglages) : l'iPhone ne propose pas Icortex dans sa feuille de
 * partage, un raccourci s'en charge.
 */
export const ScanLinkCard = () => (
  <PromptShortcutCard
    label="Scans par raccourci"
    link={useShortcutLink("receive-scan")}
    title="Partage le PDF, c'est rangé"
    intro="Depuis Mail ou Fichiers, sans ouvrir Icortex. Deux minutes à régler, une seule fois."
    prompt={scanShortcutPrompt}
    check={
      <>
        Dans l'action créée, le corps de la requête doit être <B>Fichier</B>.
      </>
    }
    tryIt={
      <>
        Ouvre le PDF d'un scan, touche <B>Partager</B>, puis <B>Scan vers Icortex</B>. La première
        fois, réponds <B>Toujours autoriser</B>.
      </>
    }
  />
);
