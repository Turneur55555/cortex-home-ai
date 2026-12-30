import { useMemo } from "react";
import type { FetchStatus } from "@tanstack/react-query";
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

/** Le serveur n'a pas encore répondu depuis l'ouverture. Hors connexion, on ne l'attend pas. */
const isComing = (query: { isFetched: boolean; fetchStatus: FetchStatus }) =>
  !query.isFetched && query.fetchStatus === "fetching";

/**
 * Ce que l'Accueil demande de noter. Les règles sont dans `lib/home/toNote.ts`.
 *
 * L'appareil ne connaît d'abord que ce qu'on y a noté : un dîner noté sur l'iPhone manquait sur l'ordinateur, et la
 * carte annonçait « rien de noté » le temps de le recevoir (30/12/2026). Elle attend donc la réponse du serveur.
 */
export function useToNote(): ToNote {
  const today = useLocalToday();
  const yesterday = addDaysYMD(today, -1);
  const { data: mealsHere } = useNutrition(yesterday);
  const closedDates = useClosedNutritionDates();
  const journal = useNutritionHabitsHistory();
  const { habitualMeals } = useNutritionHabits(yesterday);
  const body = useBodyMeasurements();

  const history = journal.data;
  const yesterdayMeals = isComing(journal)
    ? undefined
    : mealsHere && [...mealsHere, ...(history ?? []).filter((row) => row.date === yesterday)];
  const lastLoggedDate = history?.find((row) => row.date <= yesterday)?.date ?? null;
  const measures = isComing(body) ? undefined : body.data;
  const weighIn = useMemo(
    () => weighInToNote(weighIns(measures ?? []).at(-1) ?? null, today),
    [measures, today],
  );
  return {
    today,
    yesterday,
    dinner: dinnerToNote({ yesterday, yesterdayMeals, closedDates, lastLoggedDate }),
    usualDinner: habitualMeals.diner ?? null,
    weighIn,
  };
}
