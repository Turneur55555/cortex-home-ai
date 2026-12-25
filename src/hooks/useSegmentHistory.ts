// Occurrences passées d'un exercice à base de segments (course, cardio, HYROX, activités guidées),
// toutes séances terminées confondues : lues une fois par utilisateur, puis filtrées par exercice.
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import type { DisciplineId } from "@/lib/fitness/engines/types";
import { segmentTypeKey, type SegmentInstance } from "@/lib/fitness/segmentStats";
import { fetchAllRows, fetchAllRowsForIds } from "@/lib/supabase/pagedRead";

/** Segments des séances de course, saisis en direct dans `workout_segments`. */
export async function fetchCourseSegmentInstances(userId: string): Promise<SegmentInstance[]> {
  const workouts = await fetchAllRows<{ id: string; date: string }>(
    () =>
      supabase
        .from("workouts")
        .select("id, date", { count: "exact" })
        .eq("user_id", userId)
        .eq("discipline", "course")
        .eq("status", "completed")
        .order("id", { ascending: true }),
    { label: "workouts" },
  );
  if (workouts.length === 0) return [];
  const dateByWorkout = new Map(workouts.map((w) => [w.id, w.date]));

  const segments = await fetchAllRowsForIds<{
    workout_id: string;
    label: string;
    metrics: unknown;
    completed: boolean;
    exercise_id: string | null;
  }>(
    workouts.map((w) => w.id),
    (ids) =>
      supabase
        .from("workout_segments")
        .select("workout_id, label, metrics, completed, exercise_id", { count: "exact" })
        .in("workout_id", ids)
        .order("id", { ascending: true }),
    { label: "workout_segments" },
  );

  return segments.map((s) => ({
    workoutId: s.workout_id,
    date: dateByWorkout.get(s.workout_id) ?? "",
    label: s.label,
    metrics: (s.metrics ?? {}) as Record<string, number | string>,
    completed: s.completed,
    exerciseId: s.exercise_id,
  }));
}

/**
 * Segments recopiés dans `workouts.metadata.segments` à la clôture : une description complète de ce
 * qui a été fait. Les séances d'avant la phase 1 n'y ont pas de valeurs numériques : ignorées.
 */
async function fetchDisciplineSegmentInstances(
  userId: string,
  discipline: DisciplineId,
): Promise<SegmentInstance[]> {
  const workouts = await fetchAllRows<{ id: string; date: string; metadata: unknown }>(
    () =>
      supabase
        .from("workouts")
        .select("id, date, metadata", { count: "exact" })
        .eq("user_id", userId)
        .eq("discipline", discipline)
        .eq("status", "completed")
        .order("id", { ascending: true }),
    { label: "workouts" },
  );
  return workouts.flatMap((w) => {
    const segments = (w.metadata as { segments?: unknown } | null)?.segments;
    if (!Array.isArray(segments)) return [];
    return (
      segments as Array<{
        label: string;
        metrics?: Record<string, number>;
        exerciseId?: string | null;
      }>
    ).flatMap((seg) =>
      seg?.label && seg.metrics
        ? {
            workoutId: w.id,
            date: w.date,
            label: seg.label,
            metrics: seg.metrics,
            completed: true,
            exerciseId: seg.exerciseId ?? null,
          }
        : [],
    );
  });
}

const courseInstances = (userId: string | undefined) =>
  queryOptions({
    queryKey: ["fitness", "course_segment_instances_raw", userId],
    enabled: !!userId,
    staleTime: 30_000,
    queryFn: () => fetchCourseSegmentInstances(userId!),
  });

/**
 * Occurrences du même exercice : celles qui partagent son `exerciseId` quand le libellé n'en désigne
 * qu'un seul, sinon celles qui partagent son libellé (sans le suffixe de répétition « i/n »).
 */
function sameExercise(instances: SegmentInstance[], rawLabel: string): SegmentInstance[] {
  const key = segmentTypeKey(rawLabel);
  const sameLabel = instances.filter((i) => segmentTypeKey(i.label) === key);
  const ids = new Set(sameLabel.flatMap((i) => i.exerciseId || []));
  if (ids.size !== 1) return sameLabel;
  const [exerciseId] = ids;
  return instances.filter((i) => i.exerciseId === exerciseId);
}

export function useUserCourseSegmentInstances(userId: string | undefined) {
  return useQuery(courseInstances(userId));
}

/** Historique d'un exercice de course ; `undefined` désactive la lecture. */
export function useCourseSegmentHistory(rawLabel: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    ...courseInstances(user?.id),
    enabled: !!user && !!rawLabel,
    select: (instances) => sameExercise(instances, rawLabel ?? ""),
  });
}

/** Historique d'un exercice d'une autre discipline ; `undefined` désactive la lecture. */
export function useDisciplineSegmentHistory(
  discipline: DisciplineId,
  rawLabel: string | undefined,
) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["fitness", "discipline_segment_instances_raw", discipline, user?.id],
    enabled: !!user && !!rawLabel,
    staleTime: 30_000,
    queryFn: () => fetchDisciplineSegmentInstances(user!.id, discipline),
    select: (instances) => sameExercise(instances, rawLabel ?? ""),
  });
}
