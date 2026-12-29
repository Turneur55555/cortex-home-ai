import { toast } from "sonner";
import { useAddNutritionBatch, useDeleteNutrition } from "@/hooks/useNutritionData";
import { vibrate } from "@/lib/haptics";
import { MEAL_LABELS, type MealSlug } from "@/lib/nutrition/meals";

export type MealEntry = Omit<
  Parameters<ReturnType<typeof useAddNutritionBatch>["mutate"]>[0][number],
  "date"
>;

/**
 * Ajoute plusieurs aliments d'un coup (habitude, ancien dîner, plateau du frigo) — toujours annulable.
 * Une ligne qui dit d'où elle vient le garde ; sinon, c'est une habitude.
 */
export function useAddMealEntries() {
  const add = useAddNutritionBatch({ silent: true });
  const remove = useDeleteNutrition();
  return {
    isPending: add.isPending,
    addMeal: (date: string, meal: MealSlug, entries: MealEntry[], onAdded?: () => void) =>
      add.mutate(
        entries.map((entry) => ({ entry_source: "habit", ...entry, date, meal })),
        {
          onSuccess: (created) => {
            vibrate(30);
            onAdded?.();
            const plural = created.length > 1 ? "s" : "";
            toast.success(
              `${MEAL_LABELS[meal]} : ${created.length} aliment${plural} ajouté${plural}`,
              {
                action: {
                  label: "Annuler",
                  onClick: () => created.forEach((row) => remove.mutate(row.id)),
                },
                duration: 6000,
              },
            );
          },
        },
      ),
  };
}
