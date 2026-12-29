import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useUserMutation } from "@/hooks/useUserMutation";
import { useAuth } from "@/hooks/use-auth";
import { logActivity } from "@/lib/activity";
import { courseOfMetadata, genericFinishDurationMinutes } from "@/lib/fitness/courses";
import {
  completeWorkout,
  refreshAfterCompletion,
  refreshWorkoutsLocalFirst,
  workoutsRepo,
} from "@/hooks/use-fitness";
import { OFFLINE_FIRST_QUERY_OPTIONS } from "@/lib/offline/offlineQuery";
import { runExclusiveSessionClosure } from "@/lib/fitness/sessionClosure";

/**
 * Une séance hors musculation restée OUVERTE. « J'y étais » crée le cours puis le clôt aussitôt
 * (`useLogCourseFromTemplate`) : si l'application s'arrête entre les deux, le cours reste actif et
 * bloque toute nouvelle séance (INVARIANTS §2.1). Cet accès sert à le clore ou à l'annuler, rien de
 * plus : le cardio, le HYROX et la course ne se lancent plus depuis le 29/12/2026.
 */
export interface OpenCourse {
  id: string;
  name: string;
  created_at: string;
  /** Durée fixe du cours, `null` pour une ancienne séance sans cours. */
  courseMinutes: number | null;
}

const OPEN_COURSE_KEY = ["fitness", "open_course"] as const;

export function useOpenCourse() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  return useQuery({
    queryKey: OPEN_COURSE_KEY,
    enabled: !!userId,
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryFn: async (): Promise<OpenCourse | null> => {
      if (!userId) return null;
      await refreshWorkoutsLocalFirst(userId);
      const [open] = (await workoutsRepo.list(userId))
        .filter((w) => w.status === "active" && w.discipline !== "muscu")
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      if (!open) return null;
      return {
        id: open.id,
        name: open.name,
        created_at: open.created_at,
        courseMinutes: courseOfMetadata(open.metadata)?.durationMinutes ?? null,
      };
    },
  });
}

/** Clôt le cours resté ouvert, sous le même verrou que la clôture d'une séance (INVARIANTS §2.3). */
export function useCloseOpenCourse() {
  const qc = useQueryClient();
  return useUserMutation(
    async (userId, open: OpenCourse) => {
      await runExclusiveSessionClosure(open.id, "finish", async () => {
        const metadata = (await workoutsRepo.get(open.id))?.metadata ?? {};
        await completeWorkout(userId, open.id, {
          duration_minutes: genericFinishDurationMinutes(
            metadata,
            Date.now() - new Date(open.created_at).getTime(),
          ),
        });
      });
    },
    {
      success: "Cours enregistré",
      onSuccess: (_result, open, userId) => {
        logActivity("workout", `Cours enregistré : ${open.name}`, { workout_id: open.id });
        refreshAfterCompletion(qc, userId);
      },
    },
  );
}
