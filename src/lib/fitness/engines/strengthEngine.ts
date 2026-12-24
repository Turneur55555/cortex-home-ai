// ============================================================
// Génération d'une séance de Musculation par Sensei^IA : questions posées, appel de l'edge function
// `coach-workout`, puis blocs course / HYROX éventuels.
//
// Niveau et objectif ne sont pas demandés : le profil d'entraînement est déduit de l'historique
// (senseiAutoProfile.ts), comme la récupération musculaire.
// ============================================================

import { supabase } from "@/integrations/supabase/client";
import { GYMS } from "@/lib/fitness/config";
import type { AiRecoveryItem } from "@/lib/fitness/recoveryAdvice";
import { buildSenseiExplanation, type SenseiAutoProfile } from "./senseiAutoProfile";
import { buildCardioRunSegment, buildHyroxPrepSegments } from "./hyroxEngine";
import type { DisciplineId, SenseiAnswers, SenseiQuestionSpec, WorkoutTemplate } from "./types";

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
  {
    id: "training_mode",
    prompt: "Envie d'ajouter autre chose à ta séance ?",
    type: "single-choice",
    options: [
      { value: "force", label: "Uniquement musculation" },
      { value: "force_cardio", label: "🏃 + Cardio / course" },
      { value: "hyrox_prep", label: "🔥 + Préparation HYROX" },
    ],
    defaultValue: "force",
  },
];

/** Données calculées par l'app, jamais demandées à l'utilisateur. */
export interface StrengthContext {
  recovery: AiRecoveryItem[];
  autoProfile: SenseiAutoProfile;
}

export interface GeneratedSession {
  template: WorkoutTemplate;
  gymLocation: string | undefined;
  /** Discipline des blocs de `template.segments`, absente d'une séance de force pure. */
  blockDiscipline: DisciplineId | undefined;
}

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
  { recovery, autoProfile }: StrengthContext,
): Promise<GeneratedSession> {
  const { data, error } = await supabase.functions.invoke("coach-workout", {
    body: {
      mode: "muscu",
      muscles: answers.muscles,
      duration_minutes: Number(answers.duration_minutes) || 45,
      equipment: answers.equipment,
      level: autoProfile.level,
      goal: autoProfile.goal,
      training_profile: {
        sessionsConsidered: autoProfile.sessionsConsidered,
        weeklyFrequency: autoProfile.weeklyFrequency,
        avgSessionDurationMinutes: autoProfile.avgSessionDurationMinutes,
        avgRestSeconds: autoProfile.avgRestSeconds,
        optimalWeeklyVolume: autoProfile.optimalWeeklyVolume,
        progressionCyclesCompleted: autoProfile.progressionCyclesCompleted,
        mostTrainedMuscles: autoProfile.mostTrainedMuscles,
        leastTrainedMuscles: autoProfile.leastTrainedMuscles,
        overTrainedMuscles: autoProfile.overTrainedMuscles,
        exerciseProgress: autoProfile.exerciseProgress,
        neverDoneExercises: autoProfile.neverDoneExercises,
        recentSessions: autoProfile.recentSessions,
        bestProgressingExercises: autoProfile.bestProgressingExercises,
        chronicStagnationExercises: autoProfile.chronicStagnationExercises,
        abandonedExercises: autoProfile.abandonedExercises,
        bestVariants: autoProfile.bestVariants,
        fatigue: autoProfile.fatigue,
        weakPoints: autoProfile.weakPoints,
      },
      recovery,
    },
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);

  const template = toWorkoutTemplate(data as CoachWorkoutResponse);
  template.explanation = buildSenseiExplanation(
    autoProfile,
    template.exercises.map((e) => e.name),
  );

  let blockDiscipline: DisciplineId | undefined;
  if (answers.training_mode === "force_cardio") {
    template.segments = buildCardioRunSegment();
    blockDiscipline = "course";
  } else if (answers.training_mode === "hyrox_prep") {
    template.segments = buildHyroxPrepSegments(autoProfile.level);
    blockDiscipline = "hyrox";
  }

  return {
    template,
    gymLocation: typeof answers.gym_location === "string" ? answers.gym_location : undefined,
    blockDiscipline,
  };
}
