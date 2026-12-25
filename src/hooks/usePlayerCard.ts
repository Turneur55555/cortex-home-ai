import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useLocalToday } from "@/hooks/useLocalToday";
import {
  exerciseSetsRepo,
  exercisesRepo,
  refreshWorkoutsLocalFirst,
  workoutsRepo,
} from "@/hooks/use-fitness";
import { getIsOnline } from "@/lib/offline/networkStatus";
import { OFFLINE_FIRST_QUERY_OPTIONS } from "@/lib/offline/offlineQuery";
import { fetchAllRowsForIds } from "@/lib/supabase/pagedRead";
import { STRENGTH_FLOOR_DATE } from "@/lib/fitness/rpg/strengthGroups";
import {
  buildFight,
  buildPlayerCard,
  statChangesForWorkout,
  type Fight,
  type PlayerCardInput,
  type PlayerCardModel,
  type StatChange,
} from "@/lib/fitness/rpg/playerCard";

const CATEGORY_CACHE_PREFIX = "cortex.referenceCategories.v1:";

function readCategoryCache(userId: string): Record<string, string | null> {
  try {
    const raw = localStorage.getItem(CATEGORY_CACHE_PREFIX + userId);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string | null>) : {};
  } catch {
    return {};
  }
}

function writeCategoryCache(userId: string, map: Record<string, string | null>) {
  try {
    localStorage.setItem(CATEGORY_CACHE_PREFIX + userId, JSON.stringify(map));
  } catch {
    // Stockage indisponible : la carte retombe sur le classement par nom hors ligne.
  }
}

interface LocalTrainingData {
  workouts: Awaited<ReturnType<typeof workoutsRepo.list>>;
  exercises: Awaited<ReturnType<typeof exercisesRepo.list>>;
  sets: Awaited<ReturnType<typeof exerciseSetsRepo.list>>;
}

/**
 * L'historique d'entraînement qui nourrit la carte joueur (`lib/fitness/rpg/playerCard.ts`).
 *
 * - Les séances viennent du STORE LOCAL (offline-first) : les 200 séances les plus récentes y sont
 *   hydratées avec leurs exercices et séries. La carte s'affiche hors connexion, en salle, et
 *   l'écran de fin de séance voit la séance qui vient d'être close avant même sa synchronisation.
 * - Le groupe musculaire vient du référentiel (`exercise_reference.category`), lu UNE fois pour les
 *   seules références utilisées (lecture paginée bornée, INVARIANTS §4.1), gardé en cache local ;
 *   sans aucun cache, la règle retombe sur les mots-clés du nom.
 */
function useTrainingInput(): {
  isLoading: boolean;
  isFetching: boolean;
  input: PlayerCardInput | null;
} {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const today = useLocalToday();

  const local = useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: ["fitness", "player_card", userId],
    enabled: !!userId,
    // Lecture IndexedDB peu coûteuse : toujours fraîche au montage (fin de séance, retour Accueil).
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async (): Promise<LocalTrainingData> => {
      await refreshWorkoutsLocalFirst(userId!);
      const [workouts, exercises, sets] = await Promise.all([
        workoutsRepo.list(userId!),
        exercisesRepo.list(userId!),
        exerciseSetsRepo.list(userId!),
      ]);
      return { workouts, exercises, sets };
    },
  });

  const referenceIds = useMemo(() => {
    if (!local.data) return [] as string[];
    const inWindow = new Set(
      local.data.workouts
        .filter((w) => w.date >= STRENGTH_FLOOR_DATE && w.date <= today)
        .map((w) => w.id),
    );
    const ids = new Set<string>();
    for (const ex of local.data.exercises) {
      if (inWindow.has(ex.workout_id) && ex.exercise_reference_id)
        ids.add(ex.exercise_reference_id);
    }
    return [...ids].sort();
  }, [local.data, today]);

  const categories = useQuery({
    queryKey: ["fitness", "reference_categories", userId, referenceIds.join(",")],
    enabled: !!userId && referenceIds.length > 0,
    staleTime: 24 * 60 * 60 * 1000,
    networkMode: "always",
    queryFn: async (): Promise<Record<string, string | null>> => {
      const cached = readCategoryCache(userId!);
      if (!getIsOnline()) return cached;
      try {
        const rows = await fetchAllRowsForIds<{ id: string; category: string | null }>(
          referenceIds,
          (chunk) =>
            supabase
              .from("exercise_reference")
              .select("id, category", { count: "exact" })
              .in("id", chunk)
              .order("id"),
          { label: "exercise_reference (catégories de la carte joueur)" },
        );
        const merged = { ...cached };
        for (const r of rows) merged[r.id] = r.category;
        writeCategoryCache(userId!, merged);
        return merged;
      } catch {
        return cached;
      }
    },
  });

  const input = useMemo((): PlayerCardInput | null => {
    if (!local.data) return null;
    return {
      workouts: local.data.workouts,
      exercises: local.data.exercises,
      sets: local.data.sets,
      categoryByReferenceId: new Map(
        Object.entries(categories.data ?? (userId ? readCategoryCache(userId) : {})),
      ),
      todayDate: today,
    };
  }, [local.data, categories.data, userId, today]);

  return { isLoading: local.isLoading, isFetching: local.isFetching, input };
}

/** La carte joueur complète (Accueil, page Progression). */
export function usePlayerCard(): { isLoading: boolean; card: PlayerCardModel | null } {
  const { isLoading, input } = useTrainingInput();
  const card = useMemo(() => (input ? buildPlayerCard(input) : null), [input]);
  return { isLoading, card };
}

/** Le combat d'une séance contre son fantôme, et ce qu'elle a fait bouger sur la carte. */
export function useSessionFight(workoutId: string): {
  /** Faux tant que la séance qui vient d'être close n'est pas relue sur l'appareil. */
  ready: boolean;
  fight: Fight | null;
  changes: StatChange[];
} {
  const { input, isFetching } = useTrainingInput();
  const ready =
    !isFetching ||
    (input?.workouts.some((w) => w.id === workoutId && w.status === "completed") ?? false);
  const fight = useMemo(() => (input ? buildFight(input, workoutId) : null), [input, workoutId]);
  const changes = useMemo(
    () => (input ? statChangesForWorkout(input, workoutId) : []),
    [input, workoutId],
  );
  return { ready, fight, changes };
}
