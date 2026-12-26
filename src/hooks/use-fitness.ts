import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Tables } from "@/integrations/supabase/types";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { chunkIds, fetchAllRows, type RangeableQuery } from "@/lib/supabase/pagedRead";
import { useUserMutation } from "@/hooks/useUserMutation";
import { useAuth } from "@/hooks/use-auth";
import { getOfflineDb } from "@/lib/offline/db";
import { getIsOnline } from "@/lib/offline/networkStatus";
import { readMarker } from "@/lib/offline/confirmedWrites";
import { createOfflineRepository, hydrateEntitiesFromServer } from "@/lib/offline/repository";
import { createPendingIdResolver } from "@/lib/offline/pendingOptimisticId";
import { logActivity } from "@/lib/activity";
import { localDateYMD } from "@/lib/dates";
import type { DisciplineId, SessionSegment } from "@/lib/fitness/engines/types";
import { formatLiveSegments } from "@/lib/fitness/engines/registry";
import { resolveExerciseIds, tryResolveExerciseId } from "@/services/exerciseResolution";
import { identityKey } from "@/lib/fitness/recentExercises";
import type { ActiveGenericSegment } from "@/hooks/useGenericActiveSession";
import { HYBRID_BLOCKS_KEY } from "@/hooks/useGenericActiveSession";
import { OFFLINE_FIRST_QUERY_OPTIONS } from "@/lib/offline/offlineQuery";
import { collectWorkoutSyncDependencies } from "@/lib/fitness/workoutSyncDependencies";
import { allocateSetNumber, nextSetNumber } from "@/lib/fitness/setNumberAllocation";
import {
  ACTIVE_WORKOUT_CONFLICT_MESSAGE,
  startActiveWorkoutExclusively,
} from "@/lib/fitness/activeWorkoutStart";
import { runExclusiveSessionClosure } from "@/lib/fitness/sessionClosure";
import {
  FINISH_DURATION_CAP_MINUTES,
  sessionDurationOnFinish,
  validatedSetTimesForWorkout,
} from "@/lib/fitness/sessionDuration";
import type { ClosureDecision } from "@/lib/fitness/closureReview";
import { summarizeExerciseSetsForHistory } from "@/lib/fitness/sets";
import { indexExerciseHistory, pastPerformances, startingSets } from "@/lib/fitness/startingSets";
import { effortOf, type Effort } from "@/lib/fitness/timedSets";
import { workoutsServerRefreshGate } from "@/lib/offline/workoutsRefreshWindow";
import { requestSyncFlush } from "@/lib/offline/syncFlush";
import { groupBy } from "@/lib/groupBy";
import { STRENGTH_FLOOR_DATE } from "@/lib/fitness/rpg/strengthGroups";

/**
 * Offline-first (cf. src/lib/offline/, CLAUDE.md) — Cœur Fitness (vague
 * finale). Tables `workouts` / `exercises` / `exercise_sets` migrées vers
 * `createOfflineRepository`, même pattern que `useRecipes.ts`/
 * `usePhysicalGoal.ts` : toute écriture est TOUJOURS locale d'abord
 * (IndexedDB, reflétée instantanément), mise en queue de sync, lecture avec
 * hydratation en ligne + fallback local hors connexion.
 *
 * RPG (piliers permanents, CLAUDE.md) — l'attribution d'XP à la clôture
 * d'une séance (`useFinishWorkout`) est un TRIGGER SQL SERVEUR
 * (`award_xp_on_workout_complete`) déclenché quand `workouts.status` passe
 * à `'completed'` EN BASE : cette mutation reste une écriture de donnée pure
 * (désormais offline-first via `workoutsRepo.update`), la séance peut donc
 * être terminée hors connexion, et l'XP est versée naturellement dès que la
 * sync queue pousse cette mise à jour au retour du réseau — aucune logique
 * de récompense dupliquée côté client. L'XP continue d'être tenue par la base, mais l'app ne
 * l'affiche plus (rang, grades et XP retirés des écrans le 25/12/2026).
 */

// ---------- Domaines extraits (re-exports pour rétro-compat) ----------
export type { NutritionGoals } from "./useNutritionGoals";
export { useNutritionGoals, useUpsertNutritionGoals } from "./useNutritionGoals";
export {
  useBodyMeasurements,
  useAddBodyMeasurement,
  useDeleteBodyMeasurement,
  useUpdateBodyMeasurement,
} from "./useBodyTracking";

// ---------- Offline repositories (workouts / exercises / exercise_sets) ----------

type WorkoutRow = Omit<Tables<"workouts">, "metadata"> & { metadata: Record<string, unknown> };

type ExerciseRow = Tables<"exercises">;

type ExerciseSetRow = Tables<"exercise_sets">;

/** Segment générique (Course/Hyrox/hybride + blocs métriques d'une séance
 *  hôte muscu) — voir `useGenericActiveSession.ts`. Même table que le
 *  pilote online-only historique (`workout_segments`), désormais offline-
 *  first via `createOfflineRepository`, exactement comme workouts/
 *  exercises/exercise_sets ci-dessus. */
export type WorkoutSegmentRow = Omit<Tables<"workout_segments">, "metrics" | "metric_key"> & {
  metrics: Record<string, number | string>;
};

export const workoutsRepo = createOfflineRepository<WorkoutRow>("workouts");
export const exercisesRepo = createOfflineRepository("exercises");
export const exerciseSetsRepo = createOfflineRepository("exercise_sets");
export const workoutSegmentsRepo = createOfflineRepository<WorkoutSegmentRow>("workout_segments");

/** Hydrate le store local depuis le serveur (workouts + exercises +
 *  exercise_sets + workout_segments de l'utilisateur) — no-op silencieux
 *  hors connexion. Les 200 séances les plus récentes suffisent très
 *  largement à couvrir toute séance active + l'historique affiché
 *  (useWorkouts en garde 60).
 *
 *  CHANTIER 4 (MAJ-04) — les 4 lectures ci-dessous passent désormais par une
 *  fenêtre de fraîcheur partagée (`workoutsServerRefreshGate`) :
 *  - deux queries qui rafraîchissent en même temps (jusqu'à 4 sont montées
 *    pendant une séance : useWorkouts, useActiveWorkout,
 *    useActiveGenericWorkout, useActiveWorkoutSegments) partagent le MÊME
 *    aller-retour au lieu d'en faire un chacune ;
 *  - une invalidation qui suit une écriture locale déjà connue du store
 *    (validation d'une série, typiquement) ne relit plus le serveur pour rien.
 *  La lecture du store local, elle, est INCHANGÉE et reste faite à chaque
 *  appel par les `queryFn` appelantes : aucune donnée n'est perdue, seule une
 *  relecture réseau redondante disparaît. Voir `lib/offline/serverRefreshWindow.ts`
 *  pour le détail du compromis et les moments qui rouvrent la fenêtre. */
export async function refreshWorkoutsFromServer(userId: string): Promise<void> {
  if (!getIsOnline()) return;
  try {
    await workoutsServerRefreshGate.run(userId, () => fetchWorkoutsIntoLocalStore(userId));
  } catch {
    // Hors ligne ou erreur réseau : on continue avec le store local. La
    // fenêtre de fraîcheur reste OUVERTE (la garde ne l'a pas refermée,
    // l'aller-retour ayant échoué) : la prochaine lecture retentera.
  }
}

/**
 * La même relecture, sans faire attendre l'écran quand l'appareil a déjà l'historique : elle se
 * fait derrière, et l'écran se relit si elle apporte du neuf (`lib/offline/localDataChanges.ts`).
 * Sur un appareil neuf, on attend : afficher « aucune séance » serait faux.
 */
export async function refreshWorkoutsLocalFirst(userId: string): Promise<void> {
  const refreshed = refreshWorkoutsFromServer(userId);
  if (await hasLocalHistory(userId)) return;
  await refreshed;
}

/** Les séries arrivent en dernier : leur présence prouve que l'historique est descendu en entier. */
async function hasLocalHistory(userId: string): Promise<boolean> {
  const db = await getOfflineDb();
  const count = (table: string) =>
    db.countFromIndex("entities", "by-table-user", IDBKeyRange.only([table, userId]));
  const counts = await Promise.all(["workouts", "exercises", "exercise_sets"].map(count));
  return counts.every((n) => n > 0);
}

/**
 * CHANTIER 3 — MAJ-08 : BORNAGE DÉTERMINISTE DE L'HYDRATATION FITNESS.
 *
 * AVANT (mesuré sur le projet `bcwfvpwxzlmkxobvbtzp`, 03/09/2026) : seules
 * les séances étaient bornées (`limit(200)`) ; `exercises`, `exercise_sets`
 * et `workout_segments` partaient en `select("*").eq("user_id", …)` SANS
 * AUCUNE limite. Deux défauts, et le second est une perte de données :
 *   1. on rapatriait les enfants des 616 séances de l'utilisateur alors que
 *      seules 200 séances sont hydratées — le reste est inexploitable (aucun
 *      parent en local pour les joindre) ;
 *   2. surtout, `exercise_sets` compte déjà 1 128 lignes pour cet
 *      utilisateur, au-delà du plafond `max-rows` que PostgREST applique
 *      SILENCIEUSEMENT (1 000 par défaut chez Supabase) : la réponse était
 *      tronquée sans erreur, et les séries manquantes n'arrivaient JAMAIS
 *      en local.
 *
 * MAINTENANT : une stratégie parent → enfants, explicite et bornée.
 *   - les `WORKOUTS_HYDRATION_LIMIT` séances les plus récentes (valeur
 *     inchangée : 200, cf. justification métier sur la constante) ;
 *   - PUIS uniquement leurs enfants, demandés par `in(<clé parente>, …)` sur
 *     des paquets d'ids bornés, page par page jusqu'à épuisement.
 * Aucune requête ne peut donc plus être tronquée en silence, et le volume
 * transféré est proportionnel à la fenêtre réellement exploitable.
 *
 * CE QUI N'EST PAS PERDU : les écrans qui ont besoin d'un historique plus
 * profond que la fenêtre ne lisent pas le store local — ils interrogent le
 * serveur directement (`useExerciseSetHistory`, `useSenseiTrainingHistory`).
 * Et les lignes déjà hydratées lors d'un passage précédent restent en local :
 * la fenêtre borne ce qu'on RAPATRIE, elle ne supprime rien (les seules
 * suppressions locales possibles sont celles, prouvées, de la réconciliation
 * ci-dessous).
 *
 * CHANTIER 9 (E1) : `useLastExerciseSession` a QUITTÉ cette liste. Sa
 * lecture serveur n'était ni bornée ni triée — donc tronquable en silence
 * par PostgREST — et restait muette hors connexion. Elle lit désormais le
 * store local, avec la limite de fenêtre documentée dans ce hook.
 */

/**
 * Nombre de séances hydratées, de la plus récente à la plus ancienne.
 *
 * Valeur INCHANGÉE depuis l'introduction de l'hydratation fitness, et
 * conservée volontairement : elle est calée sur l'usage réel de l'app —
 * `useWorkouts` n'affiche que les 60 séances les plus récentes, la séance
 * active porte toujours la date du jour (donc toujours dans la fenêtre), et
 * les analyses d'historique profond passent par le serveur. 200 laisse donc
 * plus du triple de marge sur le seul écran qui lit vraiment le store local.
 */
const WORKOUTS_HYDRATION_LIMIT = 200;

/**
 * Lit tous les enfants de parents donnés, par paquets d'ids. `complete: true` est une PREUVE
 * (`fetchAllRows` exige le total exact annoncé par la base) : elle seule autorise une suppression
 * locale (MAJ-03). Au moindre échec, l'hydratation reste additive.
 */
async function fetchChildRows<T>(
  parentIds: Iterable<string>,
  buildQuery: (idChunk: string[]) => RangeableQuery,
): Promise<{ rows: T[]; complete: boolean }> {
  // Les paquets partent ensemble : à la suite, chacun coûtait un aller-retour de plus.
  const chunks = await Promise.allSettled(
    chunkIds([...parentIds]).map((idChunk) => fetchAllRows<T>(() => buildQuery(idChunk))),
  );
  return {
    rows: chunks.flatMap((chunk) => (chunk.status === "fulfilled" ? chunk.value : [])),
    complete: chunks.every((chunk) => chunk.status === "fulfilled"),
  };
}

/** Les lectures serveur réelles — appelées uniquement par la fenêtre de
 *  fraîcheur ci-dessus, jamais directement. Laisse remonter une erreur
 *  réseau : c'est elle qui empêche la fenêtre de se refermer sur une donnée
 *  qui n'a jamais été lue. */
async function fetchWorkoutsIntoLocalStore(userId: string): Promise<void> {
  // Repère pris avant la PREMIÈRE lecture, valable pour les quatre : une série validée pendant
  // l'aller-retour ne doit pas redevenir « à faire » (cf. `lib/offline/confirmedWrites.ts`).
  const marker = readMarker();
  const {
    data: workouts,
    error,
    count: workoutsCount,
  } = await supabase
    .from("workouts")
    .select("*", { count: "exact" })
    .eq("user_id", userId)
    .order("date", { ascending: false })
    // Départage déterministe des séances de même date — sans lui, la
    // frontière de la fenêtre serait arbitraire d'un appel à l'autre.
    .order("created_at", { ascending: false })
    .limit(WORKOUTS_HYDRATION_LIMIT);
  // Les enfants sont désormais demandés PAR séance : sans la liste des
  // séances, il n'y a rien à demander. On laisse donc remonter l'erreur —
  // la fenêtre de fraîcheur reste ouverte et la prochaine lecture retentera
  // (cf. `refreshWorkoutsFromServer`), au lieu de faire croire à un
  // rafraîchissement réussi.
  if (error || !workouts) {
    throw error ?? new Error("Lecture des séances impossible");
  }
  const workoutRows = workouts as unknown as WorkoutRow[];
  // La page Progrès compte depuis le départ : si la fenêtre s'arrête avant, on lit la suite. Sans
  // cela, passé 200 séances, un téléphone neuf aurait des totaux faux.
  while (
    workoutRows.length < (workoutsCount ?? 0) &&
    workoutRows.at(-1)!.date >= STRENGTH_FLOOR_DATE
  ) {
    const next = await supabase
      .from("workouts")
      .select("*")
      .eq("user_id", userId)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(workoutRows.length, workoutRows.length + WORKOUTS_HYDRATION_LIMIT - 1);
    if (next.error || !next.data?.length) {
      throw next.error ?? new Error("Lecture des séances impossible");
    }
    workoutRows.push(...(next.data as unknown as WorkoutRow[]));
  }

  // RÉCONCILIATION DES SUPPRESSIONS (MAJ-03) — cf.
  // `hydrateEntitiesFromServer`. Le jeu de données des séances n'est prouvé
  // COMPLET que si le nombre de lignes reçues ATTEINT le total exact annoncé
  // par la base (`count: "exact"`) : dans ce cas, et dans ce cas seulement,
  // une séance locale `synced` absente de la réponse a bien été supprimée
  // ailleurs. Si l'historique dépasse la fenêtre — ou si un plafond serveur
  // a tronqué la réponse, ou si le total est indisponible — on ne supprime
  // RIEN. On ne se fie donc PAS au seul « moins que la limite demandée » :
  // il ne distingue pas « fin du jeu de données » de « réponse tronquée par
  // `max-rows` », et cette distinction autorise des suppressions.
  const workoutsAreComplete = workoutsCount != null && workoutRows.length === workoutsCount;
  const { removedLocalIds: removedWorkoutIds } = await hydrateEntitiesFromServer<WorkoutRow>(
    "workouts",
    userId,
    workoutRows,
    { marker, ...(workoutsAreComplete && { reconcileWithin: () => true }) },
  );

  // Périmètre des enfants : les séances hydratées PLUS celles qu'on vient de
  // prouver supprimées côté serveur — leurs enfants ont disparu avec elles
  // (`ON DELETE CASCADE`), les laisser en local créerait des orphelins.
  const parentWorkoutIds = new Set<string>([
    ...workoutRows.map((workout) => workout.id),
    ...removedWorkoutIds,
  ]);

  // Les blocs ne dépendent que des séances : ils descendent en même temps que les exercices.
  const segmentsHydrated = hydrateSegments(userId, parentWorkoutIds, marker);

  const exercises = await fetchChildRows<ExerciseRow>(parentWorkoutIds, (ids) =>
    supabase
      .from("exercises")
      .select("*", { count: "exact" })
      .eq("user_id", userId)
      .in("workout_id", ids)
      .order("id"),
  );
  const { removedLocalIds: removedExerciseIds } = await hydrateEntitiesFromServer<ExerciseRow>(
    "exercises",
    userId,
    exercises.rows,
    {
      marker,
      ...(exercises.complete && {
        reconcileWithin: (row: ExerciseRow) => parentWorkoutIds.has(row.workout_id),
      }),
    },
  );

  // Même raisonnement d'un cran plus bas : `exercise_sets` ne porte pas de
  // `workout_id`, seulement `exercise_id` (cf. `workoutSyncDependencies.ts`).
  // Le périmètre est donc l'ensemble des exercices rapatriés PLUS ceux qu'on
  // vient de prouver supprimés.
  const parentExerciseIds = new Set<string>([
    ...exercises.rows.map((exercise) => exercise.id),
    ...removedExerciseIds,
  ]);
  const sets = await fetchChildRows<ExerciseSetRow>(parentExerciseIds, (ids) =>
    supabase
      .from("exercise_sets")
      .select("*", { count: "exact" })
      .eq("user_id", userId)
      .in("exercise_id", ids)
      .order("id"),
  );
  await hydrateEntitiesFromServer<ExerciseSetRow>(
    "exercise_sets",
    userId,
    sets.rows,
    // Les séries ne sont réconciliables que si LES DEUX niveaux au-dessus
    // sont prouvés complets : un exercice manquant faute de lecture
    // complète sortirait ses séries du périmètre sans qu'on puisse conclure.
    {
      marker,
      ...(sets.complete &&
        exercises.complete && {
          reconcileWithin: (row: ExerciseSetRow) => parentExerciseIds.has(row.exercise_id),
        }),
    },
  );
  await segmentsHydrated;
}

async function hydrateSegments(
  userId: string,
  parentWorkoutIds: ReadonlySet<string>,
  marker: number,
): Promise<void> {
  const segments = await fetchChildRows<WorkoutSegmentRow>(parentWorkoutIds, (ids) =>
    supabase
      .from("workout_segments")
      .select("*", { count: "exact" })
      .eq("user_id", userId)
      .in("workout_id", ids)
      .order("id"),
  );
  await hydrateEntitiesFromServer<WorkoutSegmentRow>("workout_segments", userId, segments.rows, {
    marker,
    ...(segments.complete && {
      reconcileWithin: (row: WorkoutSegmentRow) => parentWorkoutIds.has(row.workout_id),
    }),
  });
}

/** Contrainte "une seule séance active" (migration
 *  20260714150000_workouts_one_active_per_user.sql) respectée EN LOCAL
 *  avant toute création — même stratégie que `usePhysicalGoal.ts` pour "au
 *  plus un objectif actif" : vérification locale, sans appel réseau.
 *  L'index unique reste le garde-fou final côté serveur pour une éventuelle
 *  course entre deux appareils qui créeraient chacun une séance active hors
 *  connexion (edge case rare, assumé — cf. limite déjà documentée pour
 *  physical_goals). */
export async function assertNoActiveWorkout(userId: string): Promise<void> {
  const local = await workoutsRepo.list(userId);
  if (local.some((w) => w.status === "active")) {
    throw new Error(ACTIVE_WORKOUT_CONFLICT_MESSAGE);
  }
}

/** Cascade locale des enfants d'une séance (exercises + exercise_sets +
 *  workout_segments — blocs hybrides éventuels) — le serveur le fait déjà
 *  via ON DELETE CASCADE, ici on nettoie juste le store local (même pattern
 *  que `useRecipes.useDeleteRecipe` pour les ingrédients) pour ne pas
 *  laisser d'entités orphelines. `repo.remove` annule proprement toute
 *  création encore en attente (jamais de sync orpheline) et enfile un
 *  `delete` idempotent sinon. Réutilisée par `useCancelWorkout` (muscu) ET
 *  `useCancelGenericActiveWorkout` (Course/Hyrox/hybride, voir
 *  useGenericActiveSession.ts) — un seul point de cascade pour toute
 *  discipline. */
async function cascadeDeleteWorkoutChildren(userId: string, workoutId: string): Promise<void> {
  const localExercises = (await exercisesRepo.list(userId)).filter(
    (e) => e.workout_id === workoutId,
  );
  const localSets = await exerciseSetsRepo.list(userId);
  for (const ex of localExercises) {
    for (const s of localSets.filter((st) => st.exercise_id === ex.id)) {
      await exerciseSetsRepo.remove(s.id, userId);
    }
    await exercisesRepo.remove(ex.id, userId);
  }
  const localSegments = (await workoutSegmentsRepo.list(userId)).filter(
    (s) => s.workout_id === workoutId,
  );
  for (const seg of localSegments) {
    await workoutSegmentsRepo.remove(seg.id, userId);
  }
}

// ---------- Écritures partagées ----------
type NewRow<T> = Omit<T, "id" | "user_id" | "created_at" | "updated_at">;

/** Ligne `workouts` complète : le store local ne connaît pas les valeurs par défaut de la base. */
function newWorkoutRow(
  fields: Pick<WorkoutRow, "name" | "status"> & Partial<NewRow<WorkoutRow>>,
): NewRow<WorkoutRow> {
  return {
    date: localDateYMD(),
    gym_location: "Salle inconnue",
    discipline: "muscu",
    metadata: {},
    duration_minutes: null,
    notes: null,
    level_before: null,
    level_after: null,
    xp_before: null,
    xp_after: null,
    ...fields,
  };
}

/** Démarre une séance active, aujourd'hui sauf date explicite. La garde « une seule à la fois » et la
 *  création forment une section critique (voir `lib/fitness/activeWorkoutStart.ts`). */
export function startActiveWorkout(
  userId: string,
  fields: Pick<WorkoutRow, "name"> & Partial<NewRow<WorkoutRow>>,
): Promise<WorkoutRow> {
  return startActiveWorkoutExclusively(userId, async () => {
    await assertNoActiveWorkout(userId);
    return workoutsRepo.create(userId, newWorkoutRow({ ...fields, status: "active" }));
  });
}

/** Écrit un exercice, puis ses séries numérotées de 1 à n. */
export async function createExerciseWithSets(
  userId: string,
  exercise: Pick<ExerciseRow, "workout_id" | "name" | "position"> & Partial<NewRow<ExerciseRow>>,
  sets: ReadonlyArray<Effort & Pick<ExerciseSetRow, "weight" | "completed">> = [],
): Promise<void> {
  const created = await exercisesRepo.create(userId, {
    sets: null,
    reps: null,
    weight: null,
    image_path: null,
    exercise_reference_id: null,
    notes: null,
    superset_group: null,
    muscle_groups: null,
    ...exercise,
  });
  for (const [index, set] of sets.entries()) {
    await createExerciseSet(userId, { exercise_id: created.id, set_number: index + 1, ...set });
  }
}

function createExerciseSet(
  userId: string,
  set: Effort & Pick<ExerciseSetRow, "exercise_id" | "set_number" | "weight" | "completed">,
): Promise<ExerciseSetRow> {
  return exerciseSetsRepo.create(userId, {
    rest_seconds: null,
    notes: null,
    tempo: null,
    duration_seconds: null,
    ...set,
  });
}

/** Écrit les blocs métriques d'une séance, dans l'ordre reçu, rattachés à leur exercice. */
export async function createWorkoutSegments(
  userId: string,
  workoutId: string,
  segments: ReadonlyArray<
    Pick<WorkoutSegmentRow, "label" | "metrics"> & { discipline: DisciplineId }
  >,
): Promise<void> {
  const exerciseIds = await resolveExerciseIds(segments);
  for (const [position, { label, metrics, discipline }] of segments.entries()) {
    await workoutSegmentsRepo.create(userId, {
      workout_id: workoutId,
      position,
      label,
      metrics,
      completed: false,
      discipline,
      exercise_id: exerciseIds[position],
    });
  }
}

/** Position du prochain exercice ajouté à une séance : toujours en dernier. */
async function nextExercisePosition(userId: string, workoutId: string): Promise<number> {
  const positions = (await exercisesRepo.list(userId))
    .filter((e) => e.workout_id === workoutId)
    .map((e) => e.position);
  return Math.max(-1, ...positions) + 1;
}

/** Exercices et séries lus dans le STORE LOCAL, jamais dans le cache React Query (il peut porter des
 *  ids optimistes `tmp-*` ou être en retard d'une invalidation). */
async function readLocalSets(userId: string) {
  const [exercises, exerciseSets] = await Promise.all([
    exercisesRepo.list(userId),
    exerciseSetsRepo.list(userId),
  ]);
  return { exercises, exerciseSets };
}

/**
 * Clôt une séance. C'est l'arrivée de `status='completed'` EN BASE qui verse l'XP : le trigger
 * `award_xp_on_workout_complete` parcourt les exercices et les séries de la séance.
 * - `neverMergeIntoPendingCreate` : fusionnée dans son `create` en attente, la clôture arriverait
 *   avant ses exercices et le trigger s'exécuterait sur une séance vide.
 * - `dependsOnRecords` : la file poursuit après un échec, la clôture attend donc que chaque ligne de
 *   la séance ait réussi.
 */
export async function completeWorkout(
  userId: string,
  workoutId: string,
  fields: Partial<Pick<WorkoutRow, "duration_minutes" | "metadata">>,
): Promise<void> {
  const [rows, workoutSegments] = await Promise.all([
    readLocalSets(userId),
    workoutSegmentsRepo.list(userId),
  ]);
  await workoutsRepo.update(
    workoutId,
    userId,
    { ...fields, status: "completed" },
    {
      neverMergeIntoPendingCreate: true,
      dependsOnRecords: collectWorkoutSyncDependencies(workoutId, { ...rows, workoutSegments }),
    },
  );
}

/** Après une clôture : relit historiques, séries d'activité, et envoie la file sans
 *  attendre le balayage périodique (la récompense n'existe qu'une fois la clôture en base). */
export function refreshAfterCompletion(
  qc: ReturnType<typeof useQueryClient>,
  userId: string | undefined,
): void {
  for (const key of ["fitness", "user_activity", "activity_streak"]) {
    qc.invalidateQueries({ queryKey: [key] });
  }
  requestSyncFlush(userId);
}

// ---------- Workouts ----------
const WORKOUTS_KEY = ["fitness", "workouts"] as const;
export const ACTIVE_KEY = ["fitness", "active_workout"] as const;

/** Nombre de séances rendues par `useWorkouts` ; l'historique entier : `useTrainingHistory`. */
const WORKOUTS_SHOWN = 60;

/** Les séances du store local avec leurs exercices et leurs séries, la plus récente d'abord. */
export async function readWorkoutHistory(userId: string, limit?: number) {
  const [workouts, exercises, sets] = await Promise.all([
    workoutsRepo.list(userId),
    exercisesRepo.list(userId),
    exerciseSetsRepo.list(userId),
  ]);
  const setsByExercise = groupBy(sets, (row) => row.exercise_id);
  const exercisesByWorkout = groupBy(exercises, (row) => row.workout_id);
  return [...workouts]
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
    .slice(0, limit)
    .map((w) => ({
      ...w,
      // Le store local range par identifiant : sans ce tri, le déroulé de la séance est mélangé.
      exercises: [...(exercisesByWorkout.get(w.id) ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((ex) => ({
          ...ex,
          exercise_sets: [...(setsByExercise.get(ex.id) ?? [])]
            .sort((a, b) => a.set_number - b.set_number)
            .map((s) => ({
              id: s.id,
              set_number: s.set_number,
              reps: s.reps,
              weight: s.weight,
              duration_seconds: s.duration_seconds,
              completed: s.completed,
              rest_seconds: s.rest_seconds,
            })),
        })),
    }));
}

type WorkoutHistory = Awaited<ReturnType<typeof readWorkoutHistory>>;
const recentWorkouts = (all: WorkoutHistory) => all.slice(0, WORKOUTS_SHOWN);
const allWorkouts = (all: WorkoutHistory) => all;

/** Les séances récentes : ce qu'il faut pour aujourd'hui et cette semaine. */
export function useWorkouts() {
  return useWorkoutHistory(recentWorkouts);
}

/**
 * TOUT l'historique de l'appareil. Une statistique, un record ou un total se calcule ici : sur les
 * 60 dernières séances seulement, chaque nouvelle séance en effaçait une ancienne et l'app
 * annonçait de faux records (25/12/2026).
 */
export function useTrainingHistory() {
  return useWorkoutHistory(allWorkouts);
}

function useWorkoutHistory(select: (all: WorkoutHistory) => WorkoutHistory) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  return useQuery({
    queryKey: WORKOUTS_KEY,
    enabled: !!userId,
    select,
    // Offline-first (test terrain réel 28/08/2026) : cette query lit
    // `workoutsRepo`/`exercisesRepo`/`exerciseSetsRepo` (100% local, réseau
    // uniquement best-effort via `refreshWorkoutsFromServer`, déjà gardé par
    // `getIsOnline()`). Le `networkMode: "online"` par défaut de TanStack
    // Query mettrait tout refetch (ex. après une mutation offline) EN PAUSE
    // hors connexion — l'écran resterait figé sur les anciennes données
    // alors que du nouveau contenu vient d'être écrit localement. Marqueur
    // partagé depuis le chantier 3 (cf. lib/offline/offlineQuery.ts).
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryFn: async () => {
      if (!userId) return [];
      await refreshWorkoutsLocalFirst(userId);
      return readWorkoutHistory(userId);
    },
  });
}

export function useAddWorkout() {
  return useUserMutation(
    async (
      userId,
      input: {
        name: string;
        date: string;
        duration_minutes?: number | null;
        notes?: string | null;
        gym_location?: string;
        // Fondation moteurs (phase 1) : discipline + metadata sont additifs,
        // par défaut 'muscu'/{} pour tout appelant existant. Réservé aux
        // futurs moteurs (HYROX, Course, Cardio...) qui n'écrivent jamais
        // dans exercises/exercise_sets — voir src/lib/fitness/engines/types.ts.
        discipline?: DisciplineId;
        metadata?: Record<string, unknown>;
        exercises: Array<{
          name: string;
          sets?: number | null;
          reps?: number | null;
          weight?: number | null;
          image_path?: string | null;
          // Séries détaillées optionnelles (set-by-set).
          setDetails?: Array<{
            reps: number | null;
            weight: number | null;
          }> | null;
        }>;
      },
    ) => {
      const discipline = input.discipline ?? "muscu";

      // Phase 3, Étape 4 (centralisation, 2026-07-12) — résolution
      // exercise_id pour les segments génériques, AVANT l'insertion.
      // Best-effort (jamais bloquant, y compris hors connexion — voir
      // resolveExerciseIdsByLabel).
      const rawSegments = Array.isArray(
        (input.metadata as { segments?: unknown } | undefined)?.segments,
      )
        ? (input.metadata as { segments: SessionSegment[] }).segments
        : null;
      const segmentIds = await resolveExerciseIds(
        (rawSegments ?? []).map(({ label }) => ({ discipline, label })),
      );

      // `status` n'est jamais passé explicitement ici — colonne DB par
      // défaut 'completed' (une séance enregistrée directement, pas une
      // séance active). Offline-first : on doit le fixer nous-mêmes pour
      // que le store local soit immédiatement cohérent, le repository
      // n'ayant aucune connaissance des défauts de colonne serveur.
      const workout = await workoutsRepo.create(
        userId,
        newWorkoutRow({
          name: input.name,
          date: input.date,
          duration_minutes: input.duration_minutes ?? null,
          notes: input.notes ?? null,
          gym_location: input.gym_location ?? "Salle inconnue",
          status: "completed",
          discipline,
          metadata: {
            ...input.metadata,
            ...(segmentIds.length > 0 && {
              segments: rawSegments?.map((s, i) => ({ ...s, exerciseId: segmentIds[i] })),
            }),
          },
        }),
      );

      const exerciseIds = await resolveExerciseIds(
        input.exercises.map((e) => ({ discipline: "muscu", label: e.name })),
      );
      for (const [position, e] of input.exercises.entries()) {
        const valid = (e.setDetails ?? []).filter(
          (d): d is { reps: number; weight: number } =>
            d.reps != null && d.weight != null && d.reps > 0 && d.weight > 0,
        );
        const top = valid.reduce<{ reps: number; weight: number } | null>(
          (best, d) =>
            !best || d.weight > best.weight || (d.weight === best.weight && d.reps > best.reps)
              ? d
              : best,
          null,
        );
        await createExerciseWithSets(
          userId,
          {
            workout_id: workout.id,
            name: e.name,
            sets: valid.length > 0 ? valid.length : (e.sets ?? null),
            reps: top ? top.reps : (e.reps ?? null),
            weight: top ? top.weight : (e.weight ?? null),
            image_path: e.image_path ?? null,
            exercise_reference_id: exerciseIds[position],
            position,
          },
          valid.map((d) => ({ reps: d.reps, weight: d.weight, completed: true })),
        );
      }
    },
    { success: "Séance enregistrée", invalidates: [WORKOUTS_KEY] },
  );
}

export function useDeleteWorkout() {
  return useUserMutation(
    async (userId, id: string) => {
      // L'XP éventuellement versée est retirée côté serveur avant la
      // suppression (trigger `trg_reverse_xp_before_workout_delete`) une
      // fois la suppression synchronisée — inchangé, arbitré serveur.
      await cascadeDeleteWorkoutChildren(userId, id);
      await workoutsRepo.remove(id, userId);
    },
    { success: "Séance supprimée", invalidates: [WORKOUTS_KEY] },
  );
}

// ---------- Nutrition journalière (re-export) ----------
export {
  useNutrition,
  useAddNutrition,
  useAddNutritionBatch,
  useDeleteNutrition,
  useDeleteNutritionMeal,
  useUpdateNutrition,
  useCopyNutritionDay,
  useCopyNutritionMeal,
} from "./useNutritionData";

// ---------- Workout / exercise mutations ----------
export function useUpdateWorkoutName() {
  return useUserMutation(
    async (userId, { id, name }: { id: string; name: string }) => {
      await workoutsRepo.update(id, userId, { name });
    },
    { success: "Nom modifié", invalidates: [WORKOUTS_KEY] },
  );
}

/** Validation partagée hook/UI : durée entière strictement positive (minutes). */
export function isValidWorkoutDurationMinutes(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

/**
 * Corrige la date et/ou la durée d'une séance déjà terminée — cas d'usage :
 * séance validée en oubliant de la clôturer, `duration_minutes` alors
 * incohérent (ex. 187 min au lieu de 62). Met à jour la ligne EN PLACE
 * (même id, mêmes exercices/séries/performances) — ne duplique jamais.
 *
 * IMPORTANT (musculation) : changer `duration_minutes` ne modifie JAMAIS les
 * calories affichées — le moteur calorique musculation (voir
 * src/lib/fitness/eat.ts → estimateSessionCalories) ne dépend que des séries
 * validées, jamais de la durée. La durée reste ici une information purement
 * descriptive/statistique.
 */
export function useUpdateWorkoutSchedule() {
  return useUserMutation(
    async (
      userId,
      {
        id,
        date,
        durationMinutes,
      }: {
        id: string;
        date: string;
        durationMinutes: number;
      },
    ) => {
      if (!isValidWorkoutDurationMinutes(durationMinutes)) {
        throw new Error("La durée doit être un nombre entier de minutes strictement positif.");
      }
      await workoutsRepo.update(id, userId, { date, duration_minutes: durationMinutes });
    },
    {
      success: "Séance mise à jour",
      invalidates: [["fitness"], ["user_activity"], ["activity_streak"]],
    },
  );
}

/** Historique en cache : séances et leurs exercices imbriqués. */
type CachedRow = { id: string; [column: string]: unknown };
type WorkoutsCache = Array<CachedRow & { exercises?: CachedRow[] | null }>;

/** Applique `update` aux exercices de chaque séance de l'historique en cache. */
const patchExercises = (
  workouts: WorkoutsCache,
  update: (exercises: CachedRow[], workoutId: string) => CachedRow[],
): WorkoutsCache => workouts.map((w) => ({ ...w, exercises: update(w.exercises ?? [], w.id) }));

// Suppression batchée : cascade locale des séries + suppressions offline-first.
export function useDeleteExercises() {
  return useUserMutation(
    async (userId, ids: string[]) => {
      const localSets = await exerciseSetsRepo.list(userId);
      for (const id of ids) {
        for (const s of localSets.filter((st) => st.exercise_id === id)) {
          await exerciseSetsRepo.remove(s.id, userId);
        }
        await exercisesRepo.remove(id, userId);
      }
    },
    {
      success: "Exercice supprimé",
      invalidates: [ACTIVE_KEY],
      optimistic: {
        queryKey: WORKOUTS_KEY,
        update: (workouts: WorkoutsCache, ids) =>
          patchExercises(workouts, (exercises) => exercises.filter((ex) => !ids.includes(ex.id))),
      },
    },
  );
}

export function useAddExerciseToWorkout() {
  return useUserMutation(
    async (
      userId,
      {
        workoutId,
        exercise,
      }: {
        workoutId: string;
        exercise: {
          name: string;
          sets?: number | null;
          reps?: number | null;
          weight?: number | null;
        };
      },
    ) => {
      await createExerciseWithSets(userId, {
        workout_id: workoutId,
        name: exercise.name,
        sets: exercise.sets ?? null,
        reps: exercise.reps ?? null,
        weight: exercise.weight ?? null,
        exercise_reference_id: await tryResolveExerciseId("muscu", exercise.name),
        position: await nextExercisePosition(userId, workoutId),
      });
    },
    {
      success: "Exercice ajouté",
      optimistic: {
        queryKey: WORKOUTS_KEY,
        update: (workouts: WorkoutsCache, { workoutId, exercise }) =>
          patchExercises(workouts, (exercises, id) =>
            id === workoutId
              ? [
                  ...exercises,
                  {
                    id: `optimistic-${crypto.randomUUID()}`,
                    workout_id: workoutId,
                    user_id: "optimistic",
                    name: exercise.name,
                    sets: exercise.sets ?? null,
                    reps: exercise.reps ?? null,
                    weight: exercise.weight ?? null,
                    image_path: null,
                    muscle_groups: null,
                  },
                ]
              : exercises,
          ),
      },
    },
  );
}

// ---------- Active Workout types ----------
/** `duration_seconds` : la série se fait au temps (`lib/fitness/timedSets.ts`). */
export type ActiveSet = Effort & {
  id: string;
  set_number: number;
  weight: number | null;
  completed: boolean;
};

export type ActiveExercise = {
  id: string;
  name: string;
  image_path: string | null;
  sets: number | null;
  reps: number | null;
  weight: number | null;
  /** Étape 4.5 — identité métier résolue (voir ExerciseResolutionService).
   *  Additif : peut être `null` pour un exercice créé avant le câblage de
   *  la résolution, ou si la résolution a échoué sans bloquer l'écriture. */
  exercise_reference_id: string | null;
  /** Réordonnancement manuel (drag-and-drop) — voir useReorderActiveExercises.
   *  Migration `20260819090000_exercises_manual_reorder_position.sql`. */
  position: number;
  created_at: string;
  exercise_sets: ActiveSet[];
};

export type ActiveWorkout = {
  id: string;
  name: string;
  gym_location: string;
  created_at: string;
  exercises: ActiveExercise[];
};

function toActiveExercise(ex: ExerciseRow, sets: ExerciseSetRow[]): ActiveExercise {
  return {
    id: ex.id,
    name: ex.name,
    image_path: ex.image_path ?? null,
    sets: ex.sets ?? null,
    reps: ex.reps ?? null,
    weight: ex.weight ?? null,
    exercise_reference_id: ex.exercise_reference_id ?? null,
    position: ex.position ?? 0,
    created_at: ex.created_at,
    exercise_sets: [...sets]
      .sort((a, b) => a.set_number - b.set_number)
      .map((s) => ({
        id: s.id,
        set_number: s.set_number,
        ...effortOf(s),
        reps: s.reps ?? null,
        weight: s.weight ?? null,
        completed: s.completed ?? false,
      })),
  };
}

// ---------- Active Workout hooks ----------

/** Retourne la séance commencée aujourd'hui non encore terminée, ou null.
 *  C3 : la séance active est identifiée par status='active' (colonne
 *  dédiée). Phase pilote Course (2026-07-09) : filtre explicite sur
 *  discipline 'muscu' — sans ça, une séance active générique (course,
 *  HYROX... voir useGenericActiveSession.ts) serait AUSSI remontée ici et
 *  rendue par erreur avec des exercises vides. */
export function useActiveWorkout() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  return useQuery({
    queryKey: ACTIVE_KEY,
    enabled: !!userId,
    // Offline-first (test terrain réel 28/08/2026) — voir useWorkouts
    // ci-dessus : sans ce réglage, le refetch déclenché par les mutations
    // de la séance active (ajout/modif/suppression, terminer...) resterait
    // en pause hors connexion et l'écran n'afficherait jamais la séance
    // qu'on vient pourtant d'écrire localement.
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryFn: async (): Promise<ActiveWorkout | null> => {
      if (!userId) return null;
      await refreshWorkoutsLocalFirst(userId);
      const workouts = await workoutsRepo.list(userId);
      const candidates = workouts.filter((w) => w.status === "active" && w.discipline === "muscu");
      const active = [...candidates].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      if (!active) return null;

      const exercises = (await exercisesRepo.list(userId)).filter(
        (e) => e.workout_id === active.id,
      );
      const allSets = await exerciseSetsRepo.list(userId);
      const setsByExercise = groupBy(allSets, (row) => row.exercise_id);

      return {
        id: active.id,
        name: active.name,
        gym_location: active.gym_location,
        created_at: active.created_at,
        // Tri explicite par `position` — départage stable par id pour les
        // rares lignes à position égale.
        exercises: exercises
          .map((ex) => toActiveExercise(ex, setsByExercise.get(ex.id) ?? []))
          .sort((a, b) =>
            a.position !== b.position ? a.position - b.position : a.id.localeCompare(b.id),
          ),
      };
    },
  });
}

/** Crée une nouvelle séance active (sans duration_minutes = non terminée). */
export function useStartWorkout() {
  return useUserMutation(
    async (userId, { name, gym_location }: { name: string; gym_location: string }) => {
      await startActiveWorkout(userId, { name, gym_location });
    },
    { invalidates: [ACTIVE_KEY] },
  );
}

/** Musculation hybride générée par le Sensei (2026-08-05) — démarre une
 *  séance active "muscu" directement seedée avec force ET blocs métriques.
 *  Offline-first de bout en bout (audit offline 28/08/2026) : partie force
 *  (exercises/exercise_sets) ET blocs (workout_segments) passent toutes
 *  deux par les repositories locaux — même garantie que
 *  useGenericActiveSession.ts. */
export function useStartHybridStrengthWorkout() {
  return useUserMutation(
    async (
      userId,
      {
        name,
        gym_location,
        exercises,
        segments,
        blockDiscipline,
      }: {
        name: string;
        gym_location?: string;
        exercises: Array<{ name: string; sets: string; reps: string; weight: string }>;
        segments: SessionSegment[];
        blockDiscipline: DisciplineId;
      },
    ) => {
      const workout = await startActiveWorkout(userId, {
        name,
        gym_location: gym_location ?? "Salle inconnue",
      });

      // Exercices de force — mêmes colonnes/résolution que useAddWorkout,
      // séries détaillées expansées depuis sets×{reps,weight}, non validées
      // par défaut.
      const validExercises = exercises.filter((e) => e.name.trim());
      const exerciseIds = await resolveExerciseIds(
        validExercises.map((e) => ({ discipline: "muscu", label: e.name })),
      );
      for (const [position, e] of validExercises.entries()) {
        const reps = e.reps ? Number(e.reps) : null;
        const weight = e.weight ? Number(e.weight) : null;
        await createExerciseWithSets(
          userId,
          {
            workout_id: workout.id,
            name: e.name,
            sets: e.sets ? Number(e.sets) : null,
            reps,
            weight,
            exercise_reference_id: exerciseIds[position],
            position,
          },
          Array.from({ length: e.sets ? Math.max(1, Math.round(Number(e.sets))) : 0 }, () => ({
            reps,
            weight,
            completed: false,
          })),
        );
      }

      await createWorkoutSegments(
        userId,
        workout.id,
        segments.map((s) => ({
          label: s.label,
          metrics: s.metrics ?? {},
          discipline: blockDiscipline,
        })),
      );

      return workout.id;
    },
    { invalidates: [ACTIVE_KEY, HYBRID_BLOCKS_KEY] },
  );
}

/** Termine la séance active : calcule la durée et la sauvegarde — écriture
 *  de donnée pure, offline-first (voir doc en tête de fichier pour le
 *  trigger XP serveur). */
/**
 * Récap de clôture — la durée que la clôture enregistrerait MAINTENANT, calculée exactement
 * comme `useFinishWorkout` (même règle, mêmes horodatages lus dans le store LOCAL). Affichée
 * dans le récap, puis renvoyée telle quelle (ou corrigée) à la clôture : ce que le joueur voit
 * est ce qui est enregistré.
 */
export function useClosureDurationPreview(workout: Pick<ActiveWorkout, "id" | "created_at">) {
  const { user } = useAuth();
  return useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: ["fitness", "closure_duration_preview", workout.id],
    enabled: !!user,
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<number> => {
      const id = (user as { id: string }).id;
      const { exercises, exerciseSets } = await readLocalSets(id);
      return sessionDurationOnFinish({
        startedAt: workout.created_at,
        now: new Date(),
        validatedSetTimes: validatedSetTimesForWorkout(workout.id, exercises, exerciseSets),
      });
    },
  });
}

export function useFinishWorkout() {
  const qc = useQueryClient();
  return useUserMutation(
    async (
      userId,
      workout: ActiveWorkout & {
        segments?: ActiveGenericSegment[];
        /** Récap de clôture (`lib/fitness/closureReview.ts`) : séries en suspens tranchées par
         *  le joueur, et durée qu'il a confirmée ou corrigée. Absent = comportement historique. */
        closure?: ClosureDecision & { durationMinutes?: number };
      },
    ) => {
      // CHANTIER 9 (B1/B2) — VERROU DE CLÔTURE, INTERNE À LA MUTATION.
      // « Terminer » et « Annuler » écrivent au même endroit et se
      // contredisent : la seconde intention engagée est REFUSÉE, quel que
      // soit le point d'entrée (bandeau, menu, dialogue de confirmation).
      // Voir `lib/fitness/sessionClosure.ts` pour le détail des courses
      // réellement possibles avant ce chantier.
      await runExclusiveSessionClosure(workout.id, "finish", async () => {
        // Récap de clôture — les décisions du joueur sont écrites SOUS le verrou et AVANT
        // toute lecture du store local : la barrière de dépendances et le résumé ci-dessous
        // voient donc l'état tranché. Les validations partent dans la file AVANT la clôture
        // (FIFO, invariant 1.1) et sont retenues par `dependsOnRecords` : le trigger
        // `award_xp_on_workout_complete` lit bien les séries comptées.
        for (const id of workout.closure?.validateSetIds ?? []) {
          const realId = await setIdResolver.resolve(id);
          await exerciseSetsRepo.update(realId, userId, { completed: true });
        }
        for (const id of workout.closure?.removeSetIds ?? []) {
          const realId = await setIdResolver.resolve(id);
          await exerciseSetsRepo.remove(realId, userId);
        }

        // Blocs d'une séance hybride : résumé d'affichage dans `metadata.segments`.
        const segments = workout.segments ?? [];
        const metadata = segments.length > 0 && {
          ...(await workoutsRepo.get(workout.id))?.metadata,
          segments: formatLiveSegments(segments, (segment) => segment.discipline ?? "autre"),
          sessionType: "hybrid",
        };

        const { exercises: localExercises, exerciseSets: localSets } = await readLocalSets(userId);

        // Durée : `lib/fitness/sessionDuration.ts`. Une séance restée ouverte avant ou après
        // l'entraînement ne s'enregistre plus au plafond de 600 min — le temps sans série
        // validée n'est pas de l'entraînement. Lue dans le store LOCAL, comme la barrière
        // ci-dessus (le snapshot React peut être en retard d'une invalidation).
        // Une durée confirmée dans le récap fait foi (elle a été affichée telle quelle, ou
        // corrigée par le joueur — typiquement une séance saisie après coup).
        const confirmedDuration = workout.closure?.durationMinutes;
        const durationMin =
          typeof confirmedDuration === "number" && Number.isFinite(confirmedDuration)
            ? Math.min(FINISH_DURATION_CAP_MINUTES, Math.max(1, Math.round(confirmedDuration)))
            : sessionDurationOnFinish({
                startedAt: workout.created_at,
                now: new Date(),
                validatedSetTimes: validatedSetTimesForWorkout(
                  workout.id,
                  localExercises,
                  localSets,
                ),
              });

        await completeWorkout(userId, workout.id, {
          duration_minutes: durationMin,
          ...(metadata && { metadata }),
        });

        // H2 : synchronise les colonnes résumé `exercises.sets/reps/weight`
        // depuis les séries réelles — offline-first au même titre que tout
        // le reste (exercisesRepo.update écrit local + enfile la sync, aucune
        // dépendance réseau nécessaire ici).
        //
        // CHANTIER 9 (A2) — DEUX CORRECTIONS, AUCUN CHANGEMENT DE RÈGLE :
        // 1. La source est le STORE LOCAL (`localExercises`/`localSets`, déjà
        //    lus ci-dessus pour la barrière), plus le snapshot React reçu en
        //    argument. Ce dernier vient du cache React Query : il peut être en
        //    retard d'une invalidation (exercice ajouté juste avant la clôture,
        //    modification de série encore en vol) et faisait alors écrire un
        //    résumé faux — ou aucun résumé du tout.
        // 2. Un exercice sans aucune série exploitable voit son résumé remis à
        //    VIDE au lieu d'être ignoré : l'historique ne peut plus afficher un
        //    couple reps/charge qui ne correspond à aucune série.
        // La règle de calcul elle-même est inchangée et vit désormais dans
        // `lib/fitness/sets.ts` (`summarizeExerciseSetsForHistory`, testée).
        //
        // POURQUOI APRÈS la clôture et non avant : `hasLiveDependencies` ne
        // retient une opération que sur des dépendances ANTÉRIEURES
        // (`other.createdAt < op.createdAt`). Enfiler ces mises à jour avant la
        // clôture les ferait entrer dans sa barrière et RETARDERAIT le
        // versement de l'XP, alors que le trigger serveur ne lit que
        // `exercise_sets` (vérifié sur `award_xp_on_workout_complete`).
        const setsByExercise = groupBy(localSets, (row) => row.exercise_id);
        for (const ex of localExercises.filter((e) => e.workout_id === workout.id)) {
          const summary = summarizeExerciseSetsForHistory(setsByExercise.get(ex.id) ?? []);
          // Rien à corriger : on n'enfile pas d'opération de synchronisation
          // pour réécrire les valeurs déjà en place.
          if (
            ex.sets === summary.sets &&
            ex.reps === summary.reps &&
            ex.weight === summary.weight
          ) {
            continue;
          }
          try {
            await exercisesRepo.update(ex.id, userId, summary);
          } catch (e) {
            console.error("[finishWorkout] sync résumé échoué", ex.name, e);
          }
        }
      });
    },
    {
      onSuccess: (_result, workout, userId) => {
        // Pas de toast : l'écran de récompense s'affiche systématiquement à la clôture.
        logActivity("workout", `Séance terminée : ${workout.name}`, { workout_id: workout.id });
        refreshAfterCompletion(qc, userId);
      },
    },
  );
}

/**
 * « Je l'ai faite » (Accueil) — enregistre APRÈS COUP une séance de musculation déjà faite, en
 * un geste, à partir d'un brouillon confirmé (`lib/fitness/doneSession.ts`).
 *
 * Le chemin d'écriture est CELUI D'UNE SÉANCE VÉCUE EN DIRECT, jamais un INSERT déjà terminé
 * (le défaut de `useAddWorkout`, mesuré en production : séances rattrapées sans aucune série
 * détaillée, XP de record impossible puisque le trigger s'exécute avant l'arrivée des séries) :
 *   1. séance créée ACTIVE, sous la garde « une seule séance active » (INVARIANTS §2.1) ;
 *   2. exercices et séries écrits, séries COCHÉES, numérotées 1..n dans un exercice tout neuf
 *      (aucune collision possible avec un autre contexte — §2.2) ;
 *   3. clôture sous le verrou de clôture (§2.3), avec `neverMergeIntoPendingCreate` et
 *      `dependsOnRecords` construits depuis le store LOCAL — exactement comme `useFinishWorkout` :
 *      c'est l'arrivée de `status='completed'` en base, après les séries, qui déclenche l'XP
 *      (§3.1), et l'écran de récompense attend les compteurs serveur (§3.2).
 * La durée est celle que le joueur a confirmée, jamais « maintenant − début ».
 * Offline-first de bout en bout : tout passe par les repositories.
 */
export function useLogDoneWorkout() {
  const qc = useQueryClient();
  return useUserMutation(
    async (
      userId,
      input: {
        name: string;
        date: string;
        durationMinutes: number;
        exercises: Array<{
          name: string;
          imagePath: string | null;
          exerciseReferenceId: string | null;
          sets: Array<{ reps: number; weight: number; duration_seconds?: number }>;
        }>;
      },
    ): Promise<{ workoutId: string }> => {
      if (input.date > localDateYMD()) {
        throw new Error("On ne peut pas enregistrer une séance à venir.");
      }
      if (!isValidWorkoutDurationMinutes(input.durationMinutes)) {
        throw new Error("Durée de séance invalide.");
      }
      const exercises = input.exercises.filter((e) => e.name.trim() && e.sets.length > 0);
      if (exercises.length === 0) throw new Error("Aucune série à enregistrer.");

      const workout = await startActiveWorkout(userId, {
        name: input.name.trim() || "Séance",
        date: input.date,
      });

      const exerciseIds = await Promise.all(
        exercises.map((e) => e.exerciseReferenceId ?? tryResolveExerciseId("muscu", e.name)),
      );
      for (const [position, e] of exercises.entries()) {
        const sets = e.sets.map((set) => ({ ...set, completed: true }));
        await createExerciseWithSets(
          userId,
          {
            workout_id: workout.id,
            name: e.name.trim(),
            // Résumé écrit dès la création, avec la règle de la clôture : rien à mettre à jour ensuite.
            ...summarizeExerciseSetsForHistory(sets),
            image_path: e.imagePath,
            exercise_reference_id: exerciseIds[position],
            position,
          },
          sets,
        );
      }

      await runExclusiveSessionClosure(workout.id, "finish", () =>
        completeWorkout(userId, workout.id, { duration_minutes: input.durationMinutes }),
      );

      return { workoutId: workout.id };
    },
    {
      onSuccess: (_result, input, userId) => {
        logActivity("workout", `Séance enregistrée après coup : ${input.name}`, {
          date: input.date,
        });
        refreshAfterCompletion(qc, userId);
      },
    },
  );
}

/** Annule (supprime) la séance active et tout son contenu. */
export function useCancelWorkout() {
  return useUserMutation(
    async (userId, workoutId: string) => {
      // CHANTIER 9 (B1/B2) — MÊME VERROU QUE `useFinishWorkout`, et c'est le
      // point essentiel : une annulation engagée pendant une clôture (ou
      // l'inverse) supprimerait en cascade les séries et exercices que la
      // clôture est en train de déclarer au serveur. Le refus est immédiat,
      // jamais mis en attente — différer l'annulation reviendrait à
      // supprimer la séance que l'utilisateur vient de terminer.
      await runExclusiveSessionClosure(workoutId, "cancel", async () => {
        // L'XP éventuellement versée est retirée côté serveur avant la
        // suppression (trigger `trg_reverse_xp_before_workout_delete`).
        await cascadeDeleteWorkoutChildren(userId, workoutId);
        await workoutsRepo.remove(workoutId, userId);
      });
    },
    { success: "Séance annulée", invalidates: [["fitness"]] },
  );
}

/** Source pour « Refaire en live » : une séance passée avec ses exercices/séries. */
type RepeatSourceWorkout = {
  name: string | null;
  gym_location?: string | null;
  exercises?: Array<{
    name: string;
    image_path?: string | null;
    sets?: number | null;
    reps?: number | null;
    weight?: number | null;
    /** Etape 4.6c (2026-07-13) : deja porte par les lignes source
     *  (`useWorkouts()` selectionne `exercises(*)`) - additif, permet au
     *  regroupement ci-dessous de fusionner par identite reelle plutot
     *  que par nom quand elle est disponible. */
    exercise_reference_id?: string | null;
    exercise_sets?: Array<{
      set_number: number | null;
      reps: number | null;
      weight: number | null;
      duration_seconds?: number | null;
    }> | null;
  }> | null;
};

/**
 * H1 — « Refaire en live » : crée une séance ACTIVE pré-remplie depuis une
 * séance passée (exercices + séries copiées, non validées). Convention legacy
 * gérée : si un exercice n'a pas de séries détaillées, on dérive depuis les
 * colonnes résumé (weight NULL → `sets` = reps et `reps` = charge).
 */
export function useStartWorkoutFromTemplate() {
  return useUserMutation(
    async (userId, source: RepeatSourceWorkout) => {
      const workout = await startActiveWorkout(userId, {
        name: source.name || "Séance",
        gym_location: source.gym_location ?? "Salle inconnue",
      });

      // Etape 4.6c (2026-07-13) : deduplique par identite (identityKey -
      // exercise_reference_id en priorite, repli nom normalise documente).
      const groups = new Map<
        string,
        {
          name: string;
          image_path: string | null;
          exerciseReferenceId: string | null;
          setRows: Array<Effort & { weight: number | null }>;
        }
      >();
      for (const ex of source.exercises ?? []) {
        if (!ex.name.trim()) continue;
        const key = identityKey({ name: ex.name, exercise_reference_id: ex.exercise_reference_id });
        if (!groups.has(key)) {
          groups.set(key, {
            name: ex.name,
            image_path: ex.image_path ?? null,
            exerciseReferenceId: ex.exercise_reference_id ?? null,
            setRows: [],
          });
        }
        const g = groups.get(key)!;
        if (!g.image_path && ex.image_path) g.image_path = ex.image_path;
        if (!g.exerciseReferenceId && ex.exercise_reference_id) {
          g.exerciseReferenceId = ex.exercise_reference_id;
        }
        const detailed = [...(ex.exercise_sets ?? [])].sort(
          (a, b) => (a.set_number ?? 0) - (b.set_number ?? 0),
        );
        if (detailed.length > 0) {
          for (const d of detailed) g.setRows.push({ ...effortOf(d), weight: d.weight });
        } else if (ex.weight != null) {
          const n = Math.max(1, ex.sets ?? 1);
          for (let i = 0; i < n; i++) g.setRows.push({ reps: ex.reps ?? null, weight: ex.weight });
        } else if (ex.sets != null || ex.reps != null) {
          g.setRows.push({ reps: ex.sets ?? null, weight: ex.reps ?? null });
        }
      }

      const groupList = Array.from(groups.values());
      const exerciseIds = await Promise.all(
        groupList.map((g) => g.exerciseReferenceId ?? tryResolveExerciseId("muscu", g.name)),
      );
      for (const [position, g] of groupList.entries()) {
        await createExerciseWithSets(
          userId,
          {
            workout_id: workout.id,
            name: g.name,
            image_path: g.image_path,
            exercise_reference_id: exerciseIds[position],
            position,
          },
          g.setRows.map((row) => ({ ...row, completed: false })),
        );
      }
    },
    { invalidates: [ACTIVE_KEY] },
  );
}

/** Ajoute un exercice à la séance active, avec ses séries de la dernière fois (à faire), ou une
 *  série vide s'il n'a jamais été fait (`lib/fitness/startingSets.ts`). */
export function useAddExerciseToActiveWorkout() {
  const qc = useQueryClient();
  return useUserMutation(
    async (userId, { workoutId, name }: { workoutId: string; name: string }) => {
      const resolvedId = await tryResolveExerciseId("muscu", name);
      const history = indexExerciseHistory(await readWorkoutHistory(userId));
      // Un nom absent du catalogue commun garde l'identité de son historique : son record le suit.
      const exerciseReferenceId =
        resolvedId ??
        pastPerformances(history, { name }).find((past) => past.exerciseReferenceId)
          ?.exerciseReferenceId ??
        null;
      const cached = qc.getQueryData<ActiveWorkout | null>(ACTIVE_KEY);
      const known = startingSets({
        exercise: { name, exercise_reference_id: exerciseReferenceId },
        sessionName: cached?.id === workoutId ? cached.name : "",
        history,
      });
      const sets = known.length > 0 ? known : [{ reps: null, weight: null }];
      await createExerciseWithSets(
        userId,
        {
          workout_id: workoutId,
          name,
          exercise_reference_id: exerciseReferenceId,
          position:
            cached?.id === workoutId
              ? Math.max(-1, ...cached.exercises.map((e) => e.position)) + 1
              : await nextExercisePosition(userId, workoutId),
        },
        sets.map((set) => ({ ...set, completed: false })),
      );
    },
    { invalidates: [ACTIVE_KEY] },
  );
}

// ---------- Exercise set mutations ----------

/** Patch optimiste du cache de la séance active. Retourne l'état précédent. */
function patchActiveCache(
  qc: ReturnType<typeof useQueryClient>,
  updater: (w: ActiveWorkout) => ActiveWorkout,
) {
  const prev = qc.getQueryData<ActiveWorkout | null>(ACTIVE_KEY);
  if (!prev) return prev;
  qc.setQueryData<ActiveWorkout | null>(ACTIVE_KEY, updater(prev));
  return prev;
}

/** Applique `update` aux séries de chaque exercice (ou du seul `exerciseId`) de la séance active. */
const patchSets = (
  workout: ActiveWorkout,
  update: (sets: ActiveSet[]) => ActiveSet[],
  exerciseId?: string,
): ActiveWorkout => ({
  ...workout,
  exercises: workout.exercises.map((ex) =>
    !exerciseId || ex.id === exerciseId ? { ...ex, exercise_sets: update(ex.exercise_sets) } : ex,
  ),
});

/** Réordonnancement manuel (drag-and-drop) des exercices de la séance active.
 *  `orderedIds` = tous les ids de `workout.exercises` dans le nouvel ordre
 *  voulu ; chaque exercice reçoit `position` = son index. Optimiste (l'ordre
 *  est appliqué immédiatement au relâcher du doigt) — ne touche à aucune
 *  série/rep/charge, uniquement la colonne `position`. */
export function useReorderActiveExercises() {
  return useUserMutation(
    async (userId, orderedIds: string[]) => {
      for (const [position, id] of orderedIds.entries()) {
        await exercisesRepo.update(id, userId, { position });
      }
    },
    {
      optimistic: {
        queryKey: ACTIVE_KEY,
        update: (workout: ActiveWorkout, orderedIds) => ({
          ...workout,
          exercises: orderedIds.flatMap((id, position) => {
            const exercise = workout.exercises.find((ex) => ex.id === id);
            return exercise ? [{ ...exercise, position }] : [];
          }),
        }),
      },
    },
  );
}

/** Résolveur d'id optimiste `tmp-*` → id réel (voir
 *  `src/lib/offline/pendingOptimisticId.ts`) — corrige le bug "tmp-*"
 *  (audit offline 28/08/2026) : `useUpdateExerciseSet`/`useDeleteExerciseSet`
 *  ignoraient SILENCIEUSEMENT toute action utilisateur sur une série dont la
 *  création optimiste n'avait pas encore été remplacée par son vrai id dans
 *  le cache React Query. */
const setIdResolver = createPendingIdResolver();

type AddExerciseSetInput = Effort & {
  exerciseId: string;
  setNumber: number;
  weight: number | null;
};

/** Ajoute une série à un exercice de la séance active. Offline-first : le
 *  numéro de série est assigné DÉTERMINISTE à partir du store LOCAL
 *  (max existant + 1) — jamais par un aller-retour serveur : hors ligne, le
 *  store local est la seule source de vérité, et l'id client-généré + l'upsert
 *  `onConflict: id` du sync engine garantissent qu'un retry réseau après
 *  coupure ne crée jamais deux fois la même série.
 *
 *  CHANTIER 8 (A1) — la lecture du store et la création qui la consomme sont
 *  désormais SÉRIALISÉES par exercice (`allocateSetNumber`). Sans cela, deux
 *  créations rapprochées (double tap sur « + Série », restauration de la
 *  séance précédente, mutations lancées sans être attendues) lisaient toutes
 *  deux l'état d'AVANT la première écriture et produisaient le MÊME
 *  `set_number` — donc, à la synchronisation, une violation de
 *  `UNIQUE (exercise_id, set_number)`. La sérialisation est purement locale :
 *  elle n'ajoute aucune dépendance réseau et ne ralentit jamais un autre
 *  exercice. La collision ENTRE APPAREILS, elle, reste impossible à prévenir
 *  côté client : c'est le moteur qui la résout en renumérotant la série
 *  (`lib/offline/uniqueSequenceRemap.ts`). */
export function useAddExerciseSet() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const mutation = useMutation({
    mutationFn: async ({
      exerciseId,
      setNumber,
      weight,
      tmpId,
      ...effort
    }: AddExerciseSetInput & { tmpId: string }) => {
      if (!user) throw new Error("Non authentifié");
      const created = await allocateSetNumber(exerciseId, async () => {
        const localSets = (await exerciseSetsRepo.list(user.id)).filter(
          (s) => s.exercise_id === exerciseId,
        );
        return createExerciseSet(user.id, {
          exercise_id: exerciseId,
          set_number: nextSetNumber({ existing: localSets, fallback: setNumber }),
          ...effortOf(effort),
          weight,
          completed: false,
        });
      });
      setIdResolver.settle(tmpId, { ok: true, id: created.id });
      return created;
    },
    onMutate: async ({ exerciseId, setNumber, weight, tmpId, ...effort }) => {
      setIdResolver.register(tmpId);
      await qc.cancelQueries({ queryKey: ACTIVE_KEY });
      const prev = patchActiveCache(qc, (w) =>
        patchSets(
          w,
          (sets) => [
            ...sets,
            { id: tmpId, set_number: setNumber, ...effortOf(effort), weight, completed: false },
          ],
          exerciseId,
        ),
      );
      return { prev };
    },
    onSuccess: (created, { tmpId }) => {
      // Remplace l'entrée optimiste tmp-* par l'id réel dès qu'il est connu,
      // sans attendre le refetch déclenché par onSettled — ferme la fenêtre
      // de course qui causait le bug tmp-* sur un update/delete immédiat.
      patchActiveCache(qc, (w) =>
        patchSets(w, (sets) =>
          sets.map((set) => (set.id === tmpId ? { ...set, id: created.id } : set)),
        ),
      );
    },
    onError: (e: Error, { tmpId }, ctx) => {
      setIdResolver.settle(tmpId, { ok: false, error: e });
      if (ctx?.prev) qc.setQueryData(ACTIVE_KEY, ctx.prev);
      toast.error(e.message);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ACTIVE_KEY });
    },
  });

  return {
    ...mutation,
    mutate: (vars: AddExerciseSetInput) =>
      mutation.mutate({ ...vars, tmpId: `tmp-${crypto.randomUUID()}` }),
    mutateAsync: (vars: AddExerciseSetInput) =>
      mutation.mutateAsync({ ...vars, tmpId: `tmp-${crypto.randomUUID()}` }),
  };
}

/** Met à jour reps / duration_seconds / weight / completed d'une série. Si `id` est encore un
 *  id optimiste (`tmp-*`, création offline pas encore résolue), attend
 *  cette résolution au lieu d'ignorer l'action (voir `setIdResolver.resolve`
 *  ci-dessus — corrige le bug tmp-*). */
export function useUpdateExerciseSet() {
  return useUserMutation(
    async (
      userId,
      {
        id,
        ...fields
      }: {
        id: string;
        reps?: number | null;
        duration_seconds?: number | null;
        weight?: number | null;
        completed?: boolean;
      },
    ) => {
      if (Object.keys(fields).length === 0) return;
      await exerciseSetsRepo.update(await setIdResolver.resolve(id), userId, fields);
    },
    {
      optimistic: {
        queryKey: ACTIVE_KEY,
        update: (workout: ActiveWorkout, { id, ...fields }) =>
          patchSets(workout, (sets) =>
            sets.map((set) => (set.id === id ? { ...set, ...fields } : set)),
          ),
      },
    },
  );
}

/** Supprime une série par son id. Même résolution `tmp-*` que
 *  `useUpdateExerciseSet` ci-dessus — jamais d'action utilisateur ignorée
 *  silencieusement. */
export function useDeleteExerciseSet() {
  return useUserMutation(
    async (userId, id: string) => {
      await exerciseSetsRepo.remove(await setIdResolver.resolve(id), userId);
    },
    {
      optimistic: {
        queryKey: ACTIVE_KEY,
        update: (workout: ActiveWorkout, id) =>
          patchSets(workout, (sets) => sets.filter((set) => set.id !== id)),
      },
    },
  );
}

// ---------- Exercise images ----------
// Stockage Supabase (signed URLs) — reste online-only par nature : une URL
// signée n'a aucun sens hors connexion et expire de toute façon.
export function useExerciseImageUrls(paths: Array<string | null | undefined>) {
  const key = paths.filter(Boolean).sort().join("|");
  return useQuery({
    queryKey: ["fitness", "exercise-image-urls", key],
    enabled: key.length > 0,
    staleTime: 1000 * 60 * 30,
    queryFn: async () => {
      const unique = Array.from(new Set(paths.filter((p): p is string => !!p)));
      const map = new Map<string, string>();
      const { data, error } = await supabase.storage
        .from("exercise-images")
        .createSignedUrls(unique, 60 * 60);
      if (error) throw error;
      for (const item of data ?? []) {
        if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
      }
      return map;
    },
  });
}
