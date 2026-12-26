import type { JournalEntry } from "@/hooks/useNutritionData";
import type { NutritionHistoryRow } from "@/lib/nutrition/habits";
import type { MealSlug } from "@/lib/nutrition/meals";

/** Un aliment à montrer, noté ou proposé. */
export type ShownFood = Pick<
  NutritionHistoryRow,
  | "name"
  | "calories"
  | "proteins"
  | "carbs"
  | "fats"
  | "consumed_quantity"
  | "consumed_unit"
  | "consumed_grams_per_unit"
>;

/** Un des repas de la journée affichée, noté ou non. */
export interface DayMeal {
  key: string;
  /** `null` : un repas hors des cinq créneaux (anciennes lignes). */
  slug: MealSlug | null;
  label: string;
  /** Les aliments notés, le plus protéiné d'abord. */
  entries: JournalEntry[];
  /** Tant que rien n'est noté : ce que le « + » ajoutera (habitude, ancien dîner). */
  offer: ShownFood[];
  /** Combien d'anciens dîners sont proposés au choix. */
  ideas: number;
}

export const isLogged = (meal: DayMeal) => meal.entries.length > 0;
