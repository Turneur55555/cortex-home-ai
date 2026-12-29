// ============================================================
// Génération d'une séance de Musculation par Sensei^IA : questions posées, puis appel de l'edge
// function `coach-workout`.
//
// Niveau et objectif ne sont pas demandés : le profil d'entraînement est déduit de l'historique
// (senseiAutoProfile.ts), comme la récupération musculaire.
// ============================================================

import { callFunction } from "@/lib/callFunction";
import { GYMS } from "@/lib/fitness/config";
import { buildSenseiExplanation, type SenseiAutoProfile } from "./senseiAutoProfile";
import type { SenseiAnswers, SenseiQuestionSpec, WorkoutTemplate } from "./types";

export const STRENGTH_QUESTIONS: SenseiQuestionSpec[] = [
  {
    id: "muscles",
    prompt: "Quels groupes musculaires veux-tu travailler ?",
    type: "multi-choice",
  },
  {
    id: "gym_location",
    prompt: "Où vas-tu t'entraîner ?",
    type: "single-choice",
    options: GYMS.map((g) => ({ value: g, label: g })),
    defaultValue: "Keep Cool",
  },
  {
    id: "duration_minutes",
    prompt: "Combien de temps as-tu devant toi ?",
    type: "number",
    defaultValue: 45,
  },
  {
    id: "equipment",
    prompt: "Avec quel matériel ?",
    type: "single-choice",
    options: [
      { value: "maison", label: "🏠 Maison" },
      { value: "salle avec poulies", label: "🏋️ Salle avec poulies" },
      { value: "salle complète", label: "💪 Salle complète" },
    ],
    defaultValue: "salle complète",
  },
];

interface CoachWorkoutResponse {
  name: string;
  notes?: string;
  muscles_worked?: string[];
  exercises?: Array<{ name: string; sets?: number; reps?: number; weight?: number }>;
}

function toWorkoutTemplate(result: CoachWorkoutResponse): WorkoutTemplate {
  const musclesLine = result.muscles_worked?.length
    ? `Muscles sollicités : ${result.muscles_worked.join(", ")}.`
    : "";
  return {
    name: result.name,
    notes: [musclesLine, result.notes].filter(Boolean).join("\n").trim() || undefined,
    exercises: (result.exercises ?? []).map((ex) => ({
      name: ex.name,
      sets: String(ex.sets ?? ""),
      reps: String(ex.reps ?? ""),
      weight: ex.weight != null && ex.weight > 0 ? String(ex.weight) : "",
      image_path: null,
    })),
  };
}

export async function generateStrengthSession(
  answers: SenseiAnswers,
  autoProfile: SenseiAutoProfile,
): Promise<WorkoutTemplate> {
  const { level, goal, ...training_profile } = autoProfile;
  const answer = await callFunction<CoachWorkoutResponse>("coach-workout", {
    muscles: answers.muscles,
    duration_minutes: Number(answers.duration_minutes) || 45,
    equipment: answers.equipment,
    level,
    goal,
    training_profile,
  });
  const template = toWorkoutTemplate(answer);
  if (typeof answers.gym_location === "string") template.gym_location = answers.gym_location;
  template.explanation = buildSenseiExplanation(
    autoProfile,
    template.exercises.map((e) => e.name),
  );
  return template;
}
