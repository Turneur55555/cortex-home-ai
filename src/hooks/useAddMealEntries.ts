import { toast } from "sonner";
import { useAddNutritionBatch, useDeleteNutrition } from "@/hooks/useNutritionData";
import { vibrate } from "@/lib/haptics";
import { MEAL_LABELS, type MealSlug } from "@/lib/nutrition/meals";

type Entry = Omit<Parameters<ReturnType<typeof useAddNutritionBatch>["mutate"]>[0][number], "date">;

/** Ajoute d'un toucher un repas déjà connu (habitude, ancien dîner) — toujours annulable. */
export function useAddMealEntries() {
  const add = useAddNutritionBatch({ silent: true });
  const remove = useDeleteNutrition();
  return {
    isPending: add.isPending,
    addMeal: (date: string, meal: MealSlug, entries: Entry[]) =>
      add.mutate(
        entries.map((entry) => ({ ...entry, date, meal, entry_source: "habit" })),
        {
          onSuccess: (created) => {
            vibrate(30);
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
