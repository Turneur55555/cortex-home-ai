import { createExclusiveRunner } from "@/lib/exclusiveByKey";

/** Message affiché quand une séance est déjà active (garde locale `assertNoActiveWorkout`). */
export const ACTIVE_WORKOUT_CONFLICT_MESSAGE = "Une séance est déjà en cours.";

/**
 * Démarrage de séance sérialisé par utilisateur (AUD-06).
 *
 * Chaque point de démarrage LIT le store local (`assertNoActiveWorkout`) puis ÉCRIT la séance : deux
 * déclenchements rapprochés (double tap, deux mutations non attendues) liraient tous deux l'état
 * d'avant la première écriture et créeraient deux séances actives. Vérification et création passent
 * donc ensemble dans cette section critique.
 *
 * Purement local : la course entre deux appareils reste couverte par l'index unique serveur
 * `workouts_one_active_per_user`.
 */
export const startActiveWorkoutExclusively = createExclusiveRunner();
