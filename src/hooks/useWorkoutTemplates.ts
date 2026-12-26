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
import type { DisciplineId } from "@/lib/fitness/engines/types";
import { GENERIC_ACTIVE_KEY, HYBRID_BLOCKS_KEY } from "@/hooks/useGenericActiveSession";
import { courseOfTemplate, templateSessionShape } from "@/lib/fitness/courses";
import {
  indexExerciseHistory,
  livingTemplateExercise,
  type LivingTemplateExercise,
} from "@/lib/fitness/startingSets";
import { orderedTemplateItems as orderedTemplateItemsPure } from "@/lib/fitness/workoutTemplates";
import {
  ACTIVE_KEY,
  completeWorkout,
  createExerciseWithSets,
  createWorkoutSegments,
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
// / `workout_template_segments` migrées vers `createOfflineRepository`, même
// pattern que use-fitness.ts / useRecipes.ts. Démarrer une séance depuis un
// modèle déjà synchronisé localement fonctionne hors connexion (la séance
// créée réutilise workoutsRepo/exercisesRepo/exerciseSetsRepo du module
// Cœur Fitness). Les blocs métriques (`workout_segments`, seedés par un
// modèle hybride) sont offline-first via `workoutSegmentsRepo` (audit
// offline 28/08/2026) — même garantie que useGenericActiveSession.ts.
// ============================================================

const TEMPLATES_KEY = ["fitness", "workout_templates"];

type WorkoutTemplateExerciseRow = Tables<"workout_template_exercises">;

/** Musculation hybride (2026-08-19) — bloc métrique (course/HYROX/cardio)
 *  d'un modèle, pendant de `WorkoutTemplateExerciseRow` pour les blocs.
 *  `position` partage le même espace de valeurs que celui des exercices du
 *  même modèle (voir migration `20260819090000_hybrid_workout_templates.sql`)
 *  — c'est ce qui permet de reconstruire l'ordre RÉEL (force + blocs
 *  entremêlés) en fusionnant les deux listes, voir `orderedTemplateItems`
 *  (lib/fitness/workoutTemplates.ts). */
type WorkoutTemplateSegmentRow = Omit<
  Tables<"workout_template_segments">,
  "metrics" | "discipline" | "metric_key"
> & {
  metrics: Record<string, number | string>;
  discipline: DisciplineId | null;
};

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
  /** Vide pour tout modèle force-only classique — comportement 100%
   *  inchangé pour les templates existants (aucune ligne en base). */
  segments: WorkoutTemplateSegmentRow[];
}

/** Entrée éditable d'un exercice de modèle — utilisée pour créer/mettre à
 *  jour un modèle depuis l'éditeur (position dérivée de l'ordre du tableau). */
interface TemplateExerciseInput {
  name: string;
  superset_group?: number | null;
  default_sets?: number | null;
  default_reps?: number | null;
  default_weight?: number | null;
  /** Rempli : l'exercice se fait au temps (`lib/fitness/timedSets.ts`). */
  default_duration_seconds?: number | null;
  notes?: string | null;
}

/** Musculation hybride (2026-08-19) — entrée éditable d'un bloc métrique de
 *  modèle (voir WorkoutTemplateSegmentRow). */
interface TemplateSegmentInput {
  label: string;
  discipline: DisciplineId;
  metrics?: Record<string, number | string>;
}

/** Musculation hybride (2026-08-19) — un modèle est désormais une liste
 *  ORDONNÉE d'items hétérogènes (force ou bloc), discriminée par `kind` —
 *  c'est cet ordre unique qui porte la position réelle "Bench Press, Course
 *  1000m, Sled Push, Pull-ups, Row 1000m" au lieu de deux listes séparées
 *  sans relation d'ordre. `useCreateWorkoutTemplate`/`useUpdateWorkoutTemplate`
 *  éclatent ce tableau vers les deux tables, `position` = index dans CE
 *  tableau (voir replaceTemplateItems). Un modèle force-only classique n'a
 *  que des items `kind: "exercise"` — strictement le même appel qu'avant
 *  l'ajout des blocs (TemplateEditorSheet ne change rien à ce chemin). */
export type TemplateItemInput =
  | ({ kind: "exercise" } & TemplateExerciseInput)
  | ({ kind: "segment" } & TemplateSegmentInput);

/** Reconstruit la liste ordonnée `TemplateItemInput[]` d'un modèle déjà
 *  chargé — utilisée pour dupliquer un modèle (position réelle préservée)
 *  et par TemplateEditorSheet pour initialiser l'éditeur en mode édition.
 *  Fine couche d'adaptation au-dessus de `orderedTemplateItems` (domaine
 *  pur, lib/fitness/workoutTemplates.ts) vers la forme attendue par
 *  replaceTemplateItems. */
export function orderedTemplateItems(template: WorkoutTemplateRow): TemplateItemInput[] {
  return orderedTemplateItemsPure(template).map((item) =>
    item.kind === "exercise"
      ? {
          kind: "exercise",
          name: item.name,
          superset_group: item.superset_group,
          default_sets: item.default_sets,
          default_reps: item.default_reps,
          default_weight: item.default_weight,
          default_duration_seconds: item.default_duration_seconds,
          notes: item.notes,
        }
      : {
          kind: "segment",
          label: item.label,
          discipline: item.discipline as DisciplineId,
          metrics: item.metrics,
        },
  );
}

const templatesRepo = createOfflineRepository("workout_templates");
const templateExercisesRepo = createOfflineRepository("workout_template_exercises");
const templateSegmentsRepo = createOfflineRepository<WorkoutTemplateSegmentRow>(
  "workout_template_segments",
);

/** Rapatrie les modèles. Chaque lecture étant prouvée complète, un exercice retiré d'un modèle sur
 *  un autre appareil l'est aussi ici : sans cela, « Dos » démarrait avec 14 exercices sur
 *  l'ordinateur au lieu des 5 gardés sur le téléphone (25/12/2026). Best effort : en cas d'échec,
 *  le store local fait foi. */
async function refreshTemplatesFromServer(userId: string): Promise<void> {
  if (!getIsOnline()) return;
  const hydrate = async (
    table: "workout_templates" | "workout_template_exercises" | "workout_template_segments",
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
    await hydrate("workout_template_segments", () =>
      fetchAllRows(() =>
        supabase
          .from("workout_template_segments")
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
      const [templates, exercises, segments, workouts] = await Promise.all([
        templatesRepo.list(userId),
        templateExercisesRepo.list(userId),
        templateSegmentsRepo.list(userId),
        readWorkoutHistory(userId),
      ]);
      const history = indexExerciseHistory(workouts);
      const exercisesByTemplate = groupBy(exercises, (row) => row.template_id);
      const segmentsByTemplate = groupBy(segments, (row) => row.template_id);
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
          segments: [...(segmentsByTemplate.get(t.id) ?? [])]
            .sort((a, b) => a.position - b.position)
            .map((s) => ({
              ...s,
              discipline: (s.discipline as DisciplineId | null) ?? null,
              metrics: (s.metrics ?? {}) as Record<string, number | string>,
            })),
        }));
    },
  });
}

/** Supprime les exercices et blocs d'un modèle dans le store local (le serveur le fait par cascade). */
async function deleteTemplateItems(templateId: string, userId: string) {
  for (const repo of [templateExercisesRepo, templateSegmentsRepo]) {
    for (const row of await repo.list(userId)) {
      if (row.template_id === templateId) await repo.remove(row.id, userId);
    }
  }
}

/** Remplace le contenu d'un modèle par `items` : une liste ordonnée unique, répartie entre les deux
 *  tables, où `position` = index dans la liste. */
async function replaceTemplateItems(
  templateId: string,
  userId: string,
  items: TemplateItemInput[],
) {
  await deleteTemplateItems(templateId, userId);
  const exerciseIds = await resolveExerciseIds(
    items.map((item) =>
      item.kind === "exercise"
        ? { discipline: "muscu", label: item.name }
        : { discipline: item.discipline, label: item.label },
    ),
  );
  for (const [position, item] of items.entries()) {
    const link = {
      template_id: templateId,
      position,
      exercise_reference_id: exerciseIds[position],
    };
    if (item.kind === "exercise") {
      await templateExercisesRepo.create(userId, {
        ...link,
        name: item.name,
        superset_group: item.superset_group ?? null,
        default_sets: item.default_sets ?? null,
        default_reps: item.default_reps ?? null,
        default_weight: item.default_weight ?? null,
        default_duration_seconds: item.default_duration_seconds ?? null,
        notes: item.notes ?? null,
      });
    } else {
      await templateSegmentsRepo.create(userId, {
        ...link,
        label: item.label,
        discipline: item.discipline,
        metrics: item.metrics ?? {},
      });
    }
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
        items: TemplateItemInput[];
      },
    ) => {
      if (!input.name.trim()) throw new Error("Le modèle doit avoir un nom");

      const template = await templatesRepo.create(userId, {
        name: input.name.trim(),
        icon: input.icon,
        color: input.color,
        source_document_id: null,
      });

      await replaceTemplateItems(template.id, userId, input.items);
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
        items: TemplateItemInput[];
      },
    ) => {
      if (!input.name.trim()) throw new Error("Le modèle doit avoir un nom");

      await templatesRepo.update(input.id, userId, {
        name: input.name.trim(),
        icon: input.icon,
        color: input.color,
      });

      await replaceTemplateItems(input.id, userId, input.items);
    },
    { success: "Modèle mis à jour", invalidates: [TEMPLATES_KEY] },
  );
}

export function useDeleteWorkoutTemplate() {
  return useUserMutation(
    async (userId, templateId: string) => {
      await deleteTemplateItems(templateId, userId);
      await templatesRepo.remove(templateId, userId);
    },
    { success: "Modèle supprimé", invalidates: [TEMPLATES_KEY] },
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

      await replaceTemplateItems(copy.id, userId, orderedTemplateItems(source));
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
 * workoutsRepo/exercisesRepo/exerciseSetsRepo/workoutSegmentsRepo
 * (use-fitness.ts, même garantie "une seule séance active" — voir
 * assertNoActiveWorkout). Les blocs métriques du modèle (`workout_segments`)
 * sont désormais offline-first eux aussi (voir doc en tête de fichier).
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

      await createWorkoutSegments(
        userId,
        workout.id,
        [...template.segments]
          .sort((a, b) => a.position - b.position)
          .map((s) => ({
            label: s.label,
            metrics: s.metrics,
            discipline: s.discipline ?? "autre",
          })),
      );

      return workout.id;
    },
    {
      invalidates: [ACTIVE_KEY, HYBRID_BLOCKS_KEY, GENERIC_ACTIVE_KEY],
    },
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
