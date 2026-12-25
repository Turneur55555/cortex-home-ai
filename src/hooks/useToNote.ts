import { useMemo } from "react";
import { useBodyMeasurements } from "@/hooks/useBodyTracking";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useNutrition } from "@/hooks/useNutritionData";
import { useClosedNutritionDates } from "@/hooks/useNutritionDayClosures";
import { useNutritionHabits, useNutritionHabitsHistory } from "@/hooks/useNutritionHabits";
import { addDaysYMD } from "@/lib/dates";
import { weighIns } from "@/lib/fitness/weightLog";
import { dinnerToNote, weighInToNote, type WeighInToNote } from "@/lib/home/toNote";
import type { HabitualMeal } from "@/lib/nutrition/habits";

export interface ToNote {
  today: string;
  yesterday: string;
  /** Le dîner d'hier manque. */
  dinner: boolean;
  /** Le dîner habituel, s'il y en a un. */
  usualDinner: HabitualMeal | null;
  weighIn: WeighInToNote | null;
}

/** Ce que l'Accueil demande de noter. Les règles sont dans `lib/home/toNote.ts`. */
export function useToNote(): ToNote {
  const today = useLocalToday();
  const yesterday = addDaysYMD(today, -1);
  const { data: yesterdayMeals } = useNutrition(yesterday);
  const closedDates = useClosedNutritionDates();
  const { data: history } = useNutritionHabitsHistory();
  const { habitualMeals } = useNutritionHabits(yesterday);
  const { data: body } = useBodyMeasurements();

  const lastLoggedDate = history?.find((row) => row.date <= yesterday)?.date ?? null;
  const weighIn = useMemo(
    () => weighInToNote(weighIns(body ?? []).at(-1) ?? null, today),
    [body, today],
  );
  return {
    today,
    yesterday,
    dinner: dinnerToNote({ yesterday, yesterdayMeals, closedDates, lastLoggedDate }),
    usualDinner: habitualMeals.diner ?? null,
    weighIn,
  };
}
