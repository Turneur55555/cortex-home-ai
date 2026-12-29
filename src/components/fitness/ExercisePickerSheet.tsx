import {
  ExerciseExplorerSheet,
  type PickedExercise,
  type RecentExercise,
} from "./ExerciseExplorerSheet";

export type { PickedExercise, RecentExercise };

interface Props {
  onSelect: (ex: PickedExercise) => void;
  onClose: () => void;
  recentExercises: RecentExercise[];
  initialQuery?: string;
}

/** La collection, ouverte pour choisir un exercice : toucher une carte le sélectionne. */
export function ExercisePickerSheet({ onSelect, onClose, recentExercises, initialQuery }: Props) {
  return (
    <ExerciseExplorerSheet
      mode="picker"
      onClose={onClose}
      onPick={onSelect}
      recentExercises={recentExercises}
      initialQuery={initialQuery}
    />
  );
}
