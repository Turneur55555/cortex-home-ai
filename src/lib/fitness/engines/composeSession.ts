/**
 * Une séance composée à la demande par l'edge function `coach-workout`. Niveau et objectif ne se demandent
 * pas : ils se déduisent de l'historique (`senseiAutoProfile.ts`).
 */

import { callFunction } from "@/lib/callFunction";
import {
  completedSessions,
  composedCard,
  minutesPerSet,
  type CoachCard,
  type CoachWorkout,
  type ComposedExercise,
} from "@/lib/fitness/coachCards";
import { MUSCLE_CHOICES, isAtHome, type CoachRequest } from "@/lib/fitness/coachRequest";
import { normalize } from "@/lib/fitness/exerciseCatalog";
import {
  buildSenseiExplanation,
  inferSenseiAutoProfile,
  type AutoProfileWorkout,
} from "./senseiAutoProfile";

/** Sans les espaces : l'IA corrige « Extension tricepsà la poulie », et ne retrouvait plus l'exercice. */
const nameKey = (name: string) => normalize(name).replaceAll(" ", "");

/**
 * L'IA glisse parfois une consigne dans un nom (« Tirage vertical (en isométrie 2s) ») : ce serait un autre exercice,
 * sans charge ni passé. Le joueur retrouve les siens, sous le nom qu'il leur donne aujourd'hui.
 */
function withOwnNames(
  exercises: readonly ComposedExercise[],
  completed: readonly CoachWorkout[],
): ComposedExercise[] {
  const names = new Map(
    [...completed]
      .reverse()
      .flatMap((workout) => workout.exercises ?? [])
      .map(({ name }) => [nameKey(name ?? ""), (name ?? "").trim()]),
  );
  return exercises.map((exercise) => {
    const bare = exercise.name.replace(/\s*\([^)]*\)/g, "").trim();
    const name = names.get(nameKey(exercise.name)) ?? names.get(nameKey(bare)) ?? bare;
    return { ...exercise, name };
  });
}

export async function composeSession(
  request: CoachRequest,
  workouts: readonly (CoachWorkout & AutoProfileWorkout)[],
): Promise<CoachCard<never>> {
  const now = new Date();
  const completed = completedSessions(workouts);
  const chosen = MUSCLE_CHOICES.filter(({ id }) => request.muscles.includes(id));
  const profile = inferSenseiAutoProfile(completed, new Set(chosen.flatMap((c) => c.muscles)));
  const { level, goal, ...training_profile } = profile;
  const answer = await callFunction<{
    notes?: string;
    exercises?: ComposedExercise[];
  }>(
    "coach-workout",
    {
      muscles: request.muscles,
      duration_minutes: request.minutes,
      // À son rythme : 30 minutes demandées font une séance de 30 minutes.
      total_sets: Math.round(request.minutes / minutesPerSet(completed, now)),
      equipment: isAtHome(request) ? "maison" : request.equipment,
      level,
      goal,
      training_profile,
    },
    "Le coach n'a pas répondu. Vérifie ta connexion et réessaie.",
  );
  const exercises = withOwnNames(answer.exercises ?? [], completed);
  if (exercises.length === 0) throw new Error("Le coach n'a rien trouvé. Réessaie.");
  const why = buildSenseiExplanation(
    profile,
    exercises.map(({ name }) => name),
  );
  return composedCard({
    // Elle porte le nom de ce qu'on a demandé : « Biceps », « Dos + Biceps ».
    name: chosen.length > 2 ? "Sur mesure" : chosen.map(({ label }) => label).join(" + "),
    exercises,
    advice: [...why, "Tes charges sont celles de la dernière fois."].join(" "),
    notes: answer.notes?.trim() || null,
    gym: request.gym,
    workouts,
    now,
  });
}
