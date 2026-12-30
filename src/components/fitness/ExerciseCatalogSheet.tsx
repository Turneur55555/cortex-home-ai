import { ExerciseExplorerSheet } from "./ExerciseExplorerSheet";

/** La collection, ouverte pour elle-même : toucher une carte ouvre la fiche de l'exercice. */
export function ExerciseCatalogSheet({ onClose }: { onClose: () => void }) {
  return <ExerciseExplorerSheet mode="catalog" onClose={onClose} />;
}
