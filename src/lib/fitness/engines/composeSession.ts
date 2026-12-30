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
  type SenseiAutoProfile,
} from "./senseiAutoProfile";

/** Au-delà, la liste des exercices jamais faits noie ceux qui servent. */
const MAX_NEVER_DONE = 5;

/** « Biceps », « Dos + Biceps » : la séance porte le nom de ce qu'on a demandé. */
function sessionName(choices: readonly string[]): string {
  const labels = MUSCLE_CHOICES.filter(({ id }) => choices.includes(id)).map(({ label }) => label);
  return labels.length > 2 ? "Sur mesure" : labels.join(" + ");
}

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
      .map(({ name }) => [normalize(name ?? ""), (name ?? "").trim()]),
  );
  return exercises.map((exercise) => {
    const bare = exercise.name.replace(/\s*\([^)]*\)/g, "").trim();
    const name = names.get(normalize(exercise.name)) ?? names.get(normalize(bare)) ?? bare;
    return { ...exercise, name };
  });
}

/** Le profil d'entraînement, avec les seuls exercices jamais faits qui servent cette séance. */
export function profileFor(
  choices: readonly string[],
  workouts: readonly AutoProfileWorkout[],
): SenseiAutoProfile {
  const wanted = new Set(
    MUSCLE_CHOICES.filter(({ id }) => choices.includes(id)).flatMap(({ muscles }) => muscles),
  );
  const profile = inferSenseiAutoProfile(workouts);
  return {
    ...profile,
    neverDoneExercises: profile.neverDoneExercises
      .filter(({ muscles }) => muscles.some((muscle) => wanted.has(muscle)))
      .slice(0, MAX_NEVER_DONE),
  };
}

export async function composeSession(
  request: CoachRequest,
  workouts: readonly (CoachWorkout & AutoProfileWorkout)[],
): Promise<CoachCard<never>> {
  const now = new Date();
  const completed = completedSessions(workouts);
  const profile = profileFor(request.muscles, completed);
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
    name: sessionName(request.muscles),
    exercises,
    advice: [...why, "Tes charges sont celles de la dernière fois."].join(" "),
    notes: answer.notes?.trim() || null,
    gym: request.gym,
    workouts,
    now,
  });
}
