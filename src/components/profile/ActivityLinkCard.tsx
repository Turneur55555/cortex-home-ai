import { PromptShortcutCard } from "@/components/profile/PromptShortcutCard";
import { B } from "@/components/profile/ShortcutStep";
import { useShortcutLink } from "@/hooks/useShortcutLink";
import { activityShortcutPrompt } from "@/lib/health/activityShortcut";

/**
 * Le contenu de « Pouls et pas automatiques » (Réglages) : un raccourci lit Santé à heures fixes et
 * envoie le pouls au repos, les pas et la variabilité.
 */
export const ActivityLinkCard = () => (
  <PromptShortcutCard
    label="Pouls et pas automatiques"
    link={useShortcutLink("receive-activity")}
    title="Cinq envois par jour, sans rien faire"
    intro="Pouls au repos, pas et variabilité. Un envoi manqué, iPhone verrouillé, se rattrape au suivant."
    prompt={activityShortcutPrompt}
    check={
      <>
        Vérifie les cinq horaires, réglés sur <B>Exécuter immédiatement</B>, et que chaque recherche
        est groupée par <B>Jour</B>.
      </>
    }
    tryIt={
      <>
        Touche <B>▶</B> et réponds <B>Toujours autoriser</B>. Tes chiffres s'affichent ici : compare
        les pas avec ceux de l'app Santé.
      </>
    }
  />
);
