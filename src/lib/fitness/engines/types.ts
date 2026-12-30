// ============================================================
// Contrats du module Séances.
//
// On n'entraîne plus que la musculation (décision de Nathan, 29/12/2026) et on enregistre des cours
// (Lagree, `lib/fitness/courses.ts`). Le cardio, le HYROX et la course ne sont plus proposés nulle
// part ; leurs anciennes séances restent lisibles (`pastSession.ts`).
//
// Seule la musculation écrit dans `exercises` / `exercise_sets`. Le contenu des autres séances vit
// dans `workouts.metadata`, jamais lu par la carte joueur.
// ============================================================

/** Valeurs de `workouts.discipline` en base. */
export type DisciplineId = "muscu" | "hyrox" | "course" | "cardio" | "guided" | "autre";

/** Une séance recopiée, relue dans WorkoutSheet avant enregistrement. */
export interface WorkoutTemplate {
  name: string;
  exercises: {
    name: string;
    sets: string;
    reps: string;
    weight: string;
    image_path: string | null;
  }[];
}
