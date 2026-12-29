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

// ---- Dialogue Sensei ----

export type SenseiAnswerValue = string | number | boolean | string[] | undefined;

/** Réponses accumulées par le dialogue, indexées par `SenseiQuestionSpec.id`. */
export type SenseiAnswers = Record<string, SenseiAnswerValue>;

export interface SenseiQuestionSpec {
  /** Clé dans SenseiAnswers. */
  id: string;
  prompt: string;
  type: "single-choice" | "multi-choice" | "number";
  options?: Array<{ value: string; label: string }>;
  defaultValue?: SenseiAnswerValue;
}

// ---- Résultat de génération ----

interface WorkoutTemplateExercise {
  name: string;
  sets: string;
  reps: string;
  weight: string;
  image_path: string | null;
}

/** Séance générée ou recopiée, relue dans WorkoutSheet avant enregistrement. */
export interface WorkoutTemplate {
  name: string;
  /** La salle, quand elle est connue. */
  gym_location?: string;
  exercises: WorkoutTemplateExercise[];
  notes?: string;
  /** Explication des choix de Sensei, toujours tirée de données réelles, jamais un texte d'IA. */
  explanation?: string[];
}
