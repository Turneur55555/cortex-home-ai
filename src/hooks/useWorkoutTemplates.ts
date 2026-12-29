import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { useUserMutation } from "@/hooks/useUserMutation";
import { useAuth } from "@/hooks/use-auth";
import { readMarker } from "@/lib/offline/confirmedWrites";
import { getIsOnline } from "@/lib/offline/networkStatus";
import { createOfflineRepository, hydrateEntitiesFromServer } from "@/lib/offline/repository";
import { fetchAllRows } from "@/lib/supabase/pagedRead";
import { resolveExerciseIds, tryResolveExerciseId } from "@/services/exerciseResolution";
import { courseOfTemplate, templateSessionShape } from "@/lib/fitness/courses";
import {
  indexExerciseHistory,
  livingTemplateExercise,
  type LivingTemplateExercise,
} from "@/lib/fitness/startingSets";
import {
  ACTIVE_KEY,
  completeWorkout,
  createExerciseWithSets,
  readWorkoutHistory,
  refreshAfterCompletion,
  refreshWorkoutsLocalFirst,
  startActiveWorkout,
} from "@/hooks/use-fitness";
import { runExclusiveSessionClosure } from "@/lib/fitness/sessionClosure";
import { logActivity } from "@/lib/activity";
import { OFFLINE_FIRST_QUERY_OPTIONS } from "@/lib/offline/offlineQuery";
import { groupBy } from "@/lib/groupBy";

// ============================================================
// Modèles de séance ("Utiliser une séance sauvegardée") — module Nouvelle
// séance / Choisir une épreuve. SANS LIEN avec Sensei (moteur d'IA, voir
// src/lib/fitness/engines/) : un modèle est uniquement une structure de
// séance réutilisable (exercices, ordre, supersets, notes, paramètres par
// défaut) pour démarrer rapidement. Distinct de useStartWorkoutFromTemplate
// (use-fitness.ts) qui est "Refaire en live" — rejoue une séance PASSÉE par
// son id, pas un modèle nommé par l'utilisateur.
//
// Offline-first (CLAUDE.md) — `workout_templates` / `workout_template_exercises`
// migrées vers `createOfflineRepository`, même
// pattern que use-fitness.ts / useRecipes.ts. Démarrer une séance depuis un
// modèle déjà synchronisé localement fonctionne hors connexion (la séance
// créée réutilise workoutsRepo/exercisesRepo/exerciseSetsRepo du module
// Cœur Fitness). Un modèle ne contient que des exercices de musculation : les blocs de course et de
// HYROX ont été retirés le 29/12/2026 (`workout_template_segments` était vide).
// ============================================================

const TEMPLATES_KEY = ["fitness", "workout_templates"];

type WorkoutTemplateExerciseRow = Tables<"workout_template_exercises">;

export interface WorkoutTemplateRow {
  id: string;
  name: string;
  icon: string;
  color: string;
  created_at: string;
  updated_at: string;
  /** Cours encadré démarré par ce modèle (`lagree`) ; `null` = modèle de
   *  musculation. Voir `lib/fitness/courses.ts`. */
  course_key: string | null;
  /** Chaque exercice porte ses valeurs À JOUR (`lib/fitness/startingSets.ts`) : celles de la
   *  dernière fois, sauf si le modèle a été réglé depuis. */
  exercises: LivingTemplateExercise<WorkoutTemplateExerciseRow>[];
}

/** Entrée éditable d'un exercice de modèle — utilisée pour créer/mettre à
 *  jour un modèle depuis l'éditeur (position dérivée de l'ordre du tableau). */
export interface TemplateExerciseInput {
  name: string;
  superset_group?: number | null;
  default_sets?: number | null;
  default_reps?: number | null;
  default_weight?: number | null;
  /** Rempli : l'exercice se fait au temps (`lib/fitness/timedSets.ts`). */
  default_duration_seconds?: number | null;
  notes?: string | null;
}

const templatesRepo = createOfflineRepository("workout_templates");
const templateExercisesRepo = createOfflineRepository("workout_template_exercises");

/** Rapatrie les modèles. Chaque lecture étant prouvée complète, un exercice retiré d'un modèle sur
 *  un autre appareil l'est aussi ici : sans cela, « Dos » démarrait avec 14 exercices sur
 *  l'ordinateur au lieu des 5 gardés sur le téléphone (25/12/2026). Best effort : en cas d'échec,
 *  le store local fait foi. */
async function refreshTemplatesFromServer(userId: string): Promise<void> {
  if (!getIsOnline()) return;
  const hydrate = async (
    table: "workout_templates" | "workout_template_exercises",
    readAll: () => Promise<{ id: string }[]>,
  ) => {
    const marker = readMarker();
    const rows = await readAll();
    await hydrateEntitiesFromServer(table, userId, rows, { marker, reconcileWithin: () => true });
  };
  const complete = { count: "exact" } as const;
  try {
    await hydrate("workout_templates", () =>
      fetchAllRows(() =>
        supabase.from("workout_templates").select("*", complete).eq("user_id", userId).order("id"),
      ),
    );
    await hydrate("workout_template_exercises", () =>
      fetchAllRows(() =>
        supabase
          .from("workout_template_exercises")
          .select("*", complete)
          .eq("user_id", userId)
          .order("id"),
      ),
    );
  } catch (error) {
    console.error("[templates] modèles non rafraîchis :", error);
  }
}

/** N'attend le serveur que si l'appareil n'a encore aucun modèle. */
async function refreshTemplatesLocalFirst(userId: string): Promise<void> {
  const refreshed = refreshTemplatesFromServer(userId);
  const [templates, exercises] = await Promise.all([
    templatesRepo.list(userId),
    templateExercisesRepo.list(userId),
  ]);
  if (templates.length > 0 && exercises.length > 0) return;
  await refreshed;
}

export function useWorkoutTemplates() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  return useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: TEMPLATES_KEY,
    enabled: !!userId,
    queryFn: async (): Promise<WorkoutTemplateRow[]> => {
      if (!userId) return [];
      // Les séances d'abord : ce sont elles qui mettent les charges des modèles à jour.
      await Promise.all([refreshTemplatesLocalFirst(userId), refreshWorkoutsLocalFirst(userId)]);
      const [templates, exercises, workouts] = await Promise.all([
        templatesRepo.list(userId),
        templateExercisesRepo.list(userId),
        readWorkoutHistory(userId),
      ]);
      const history = indexExerciseHistory(workouts);
      const exercisesByTemplate = groupBy(exercises, (row) => row.template_id);
      return [...templates]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((t) => ({
          id: t.id,
          name: t.name,
          icon: t.icon,
          color: t.color,
          course_key: t.course_key ?? null,
          created_at: t.created_at,
          updated_at: t.updated_at,
          exercises: [...(exercisesByTemplate.get(t.id) ?? [])]
            .sort((a, b) => a.position - b.position)
            .map((exercise) => livingTemplateExercise(exercise, t.name, history)),
        }));
    },
  });
}

/** Supprime les exercices d'un modèle dans le store local (le serveur le fait par cascade). */
async function deleteTemplateExercises(templateId: string, userId: string) {
  for (const row of await templateExercisesRepo.list(userId)) {
    if (row.template_id === templateId) await templateExercisesRepo.remove(row.id, userId);
  }
}

/** Remplace les exercices d'un modèle : `position` = index dans la liste. */
async function replaceTemplateExercises(
  templateId: string,
  userId: string,
  exercises: readonly TemplateExerciseInput[],
) {
  await deleteTemplateExercises(templateId, userId);
  const exerciseIds = await resolveExerciseIds(
    exercises.map(({ name }) => ({ discipline: "muscu", label: name })),
  );
  for (const [position, exercise] of exercises.entries()) {
    await templateExercisesRepo.create(userId, {
      template_id: templateId,
      position,
      exercise_reference_id: exerciseIds[position],
      name: exercise.name,
      superset_group: exercise.superset_group ?? null,
      default_sets: exercise.default_sets ?? null,
      default_reps: exercise.default_reps ?? null,
      default_weight: exercise.default_weight ?? null,
      default_duration_seconds: exercise.default_duration_seconds ?? null,
      notes: exercise.notes ?? null,
    });
  }
}

export function useCreateWorkoutTemplate() {
  return useUserMutation(
    async (
      userId,
      input: {
        name: string;
        icon: string;
        color: string;
        exercises: TemplateExerciseInput[];
      },
    ) => {
      if (!input.name.trim()) throw new Error("Le modèle doit avoir un nom");

      const template = await templatesRepo.create(userId, {
        name: input.name.trim(),
        icon: input.icon,
        color: input.color,
        source_document_id: null,
      });

      await replaceTemplateExercises(template.id, userId, input.exercises);
      return template.id;
    },
    { success: "Modèle créé", invalidates: [TEMPLATES_KEY] },
  );
}

export function useUpdateWorkoutTemplate() {
  return useUserMutation(
    async (
      userId,
      input: {
        id: string;
        name: string;
        icon: string;
        color: string;
        exercises: TemplateExerciseInput[];
      },
    ) => {
      if (!input.name.trim()) throw new Error("Le modèle doit avoir un nom");

      await templatesRepo.update(input.id, userId, {
        name: input.name.trim(),
        icon: input.icon,
        color: input.color,
      });

      await replaceTemplateExercises(input.id, userId, input.exercises);
    },
    { success: "Modèle mis à jour", invalidates: [TEMPLATES_KEY] },
  );
}

export function useDeleteWorkoutTemplates() {
  return useUserMutation(
    async (userId, templateIds: readonly string[]) => {
      for (const templateId of templateIds) {
        await deleteTemplateExercises(templateId, userId);
        await templatesRepo.remove(templateId, userId);
      }
    },
    {
      success: (_result, { length }) =>
        length === 1 ? "Séance supprimée" : `${length} séances effacées`,
      invalidates: [TEMPLATES_KEY],
    },
  );
}

export function useDuplicateWorkoutTemplate() {
  return useUserMutation(
    async (userId, source: WorkoutTemplateRow) => {
      const copy = await templatesRepo.create(userId, {
        name: `${source.name} (copie)`,
        icon: source.icon,
        color: source.color,
        source_document_id: null,
        ...(source.course_key ? { course_key: source.course_key } : {}),
      });

      await replaceTemplateExercises(copy.id, userId, source.exercises);
      return copy.id;
    },
    { success: "Modèle dupliqué", invalidates: [TEMPLATES_KEY] },
  );
}

/**
 * Démarre une séance ACTIVE depuis un modèle : structure complète reprise
 * (exercices, ordre, supersets, notes), séries préparées aux charges de la
 * dernière fois (`planned_sets`, `lib/fitness/startingSets.ts`). Offline-first
 * dès lors que le modèle est déjà synchronisé localement : réutilise
 * workoutsRepo/exercisesRepo/exerciseSetsRepo (use-fitness.ts, même garantie
 * "une seule séance active" — voir assertNoActiveWorkout).
 */
export function useStartWorkoutFromSavedTemplate() {
  return useUserMutation(
    async (userId, template: WorkoutTemplateRow) => {
      // Cours encadré (Lagree) : le modèle démarre une séance déjà remplie (zones, durée, salle). La
      // clé `metadata.course` est ce que lit le trigger serveur pour verser l'XP de cours.
      const { gymLocation, discipline, metadata } = templateSessionShape(template);
      const workout = await startActiveWorkout(userId, {
        name: template.name,
        gym_location: gymLocation,
        discipline,
        metadata,
      });

      const exercises = [...template.exercises].sort((a, b) => a.position - b.position);
      const exerciseIds = await Promise.all(
        exercises.map((e) => e.exercise_reference_id ?? tryResolveExerciseId("muscu", e.name)),
      );
      for (const [index, e] of exercises.entries()) {
        await createExerciseWithSets(
          userId,
          {
            workout_id: workout.id,
            name: e.name,
            notes: e.notes,
            superset_group: e.superset_group,
            exercise_reference_id: exerciseIds[index],
            position: e.position,
          },
          // Séries à faire, exactement celles que l'écran d'avant séance a montrées.
          e.planned_sets.map((set) => ({ ...set, completed: false })),
        );
      }

      return workout.id;
    },
    { invalidates: [ACTIVE_KEY] },
  );
}

/**
 * Cours encadré (Lagree) — « juste une indication » (demande de Nathan,
 * 05/11/2026) : toucher le modèle ENREGISTRE le cours déjà fait, sans séance
 * à suivre à l'écran. Un cours dure toujours sa durée (50 min), aujourd'hui.
 *
 * Même chemin que « Je l'ai faite » (INVARIANTS §3.5) : la séance est créée
 * ACTIVE sous la garde « une seule séance active » (§2.1), puis close par une
 * opération SÉPARÉE (`neverMergeIntoPendingCreate`) — jamais un INSERT déjà
 * terminé, sinon le trigger d'XP ne verrait jamais la transition. Le montant
 * d'XP reste décidé par le serveur (§3.1).
 */
export function useLogCourseFromTemplate() {
  const qc = useQueryClient();
  return useUserMutation(
    async (userId, template: WorkoutTemplateRow): Promise<{ workoutId: string }> => {
      const course = courseOfTemplate(template);
      if (!course) throw new Error("Ce modèle n'est pas un cours.");
      const { gymLocation, discipline, metadata } = templateSessionShape(template);
      const workout = await startActiveWorkout(userId, {
        name: template.name,
        gym_location: gymLocation,
        discipline,
        metadata,
      });
      await runExclusiveSessionClosure(workout.id, "finish", () =>
        completeWorkout(userId, workout.id, { duration_minutes: course.durationMinutes }),
      );

      return { workoutId: workout.id };
    },
    {
      onSuccess: (_result, template, userId) => {
        logActivity("workout", `Cours enregistré : ${template.name}`, {});
        refreshAfterCompletion(qc, userId);
      },
    },
  );
}
