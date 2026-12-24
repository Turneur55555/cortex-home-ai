// Point d'entrée unique des disciplines : l'UI et l'historique lisent ce registre, jamais un moteur
// particulier ni un switch(discipline).
import type { DisciplineEngine, DisciplineId, LiveSegmentRow, SessionSegment } from "./types";
import { genericFormatLiveSegment } from "./sessionViewHelpers";
import { CardioWorkoutEngine } from "./cardioEngine";
import { HyroxWorkoutEngine } from "./hyroxEngine";
import { CourseWorkoutEngine } from "./courseEngine";
import { GuidedActivityEngine } from "./guidedEngine";
import { FreeformActivityEngine } from "./freeformEngine";

export const ENGINE_REGISTRY: Record<DisciplineId, DisciplineEngine> = {
  muscu: { id: "muscu", label: "Musculation", icon: "Dumbbell", accentClassName: "text-primary" },
  cardio: CardioWorkoutEngine,
  hyrox: HyroxWorkoutEngine,
  course: CourseWorkoutEngine,
  guided: GuidedActivityEngine,
  autre: FreeformActivityEngine,
};

/** Disciplines proposées comme bloc à l'intérieur d'une séance de Musculation. */
export const BLOCK_ENGINES = Object.values(ENGINE_REGISTRY).filter((e) => e.id !== "muscu");

/** Segments live → `workouts.metadata.segments`, dans l'ordre de la séance (jamais trié en place : la
 *  liste reçue peut être celle du cache React Query). */
export function formatLiveSegments<
  S extends LiveSegmentRow & { position: number; exerciseId?: string | null },
>(segments: readonly S[], disciplineOf: (segment: S) => DisciplineId): SessionSegment[] {
  return [...segments]
    .sort((a, b) => a.position - b.position)
    .map((segment) => {
      const format =
        ENGINE_REGISTRY[disciplineOf(segment)]?.formatLiveSegment ?? genericFormatLiveSegment;
      return { ...format(segment), exerciseId: segment.exerciseId };
    });
}
