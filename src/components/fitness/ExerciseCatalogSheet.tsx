import { ExerciseExplorerSheet } from "./ExerciseExplorerSheet";
import type { ExerciseStats } from "@/utils/fitness/exercise-stats";

interface Props {
  onClose: () => void;
  /** Historique/records déjà calculés par SeancesTab (computePRs) — réutilisés
   *  tels quels par la fiche d'analyse ouverte depuis le Catalogue. */
  stats: ExerciseStats;
}

/** La collection, ouverte pour elle-même : toucher une carte ouvre la fiche de l'exercice. */
export function ExerciseCatalogSheet({ onClose, stats }: Props) {
  return <ExerciseExplorerSheet mode="catalog" onClose={onClose} stats={stats} />;
}
