import type { PerformedSet } from "@/lib/fitness/performedSets";
import { estimate1RM } from "@/lib/fitness/strength";
import { heldSeconds } from "@/lib/fitness/timedSets";

/** Les meilleures marques d'un exercice. */
export interface ExerciseBest {
  weight: number;
  /** À cette charge. */
  reps: number;
  oneRM: number;
  /** Le plus long temps tenu à cette charge ; 0 pour un exercice en répétitions. */
  seconds: number;
}

/** La charge la plus lourde, ses répétitions (ou son temps), et le 1RM estimé le plus haut. */
export function bestMarks(
  sessions: ReadonlyArray<{ sets: readonly PerformedSet[] }>,
): ExerciseBest {
  const best: ExerciseBest = { weight: 0, reps: 0, oneRM: 0, seconds: 0 };
  for (const set of sessions.flatMap(({ sets }) => sets)) {
    const { reps } = set;
    if (reps === null || reps <= 0) continue;
    const weight = Math.max(0, set.weight ?? 0);
    const seconds = heldSeconds(set) ?? 0;
    if (weight > best.weight) Object.assign(best, { weight, reps, seconds });
    else if (weight === best.weight) {
      best.reps = Math.max(best.reps, reps);
      best.seconds = Math.max(best.seconds, seconds);
    }
    if (weight > 0 && seconds === 0)
      best.oneRM = Math.max(best.oneRM, estimate1RM(weight, reps) ?? 0);
  }
  // Une série au temps compte pour une répétition : plus d'une, et ce sont elles, la marque.
  if (best.reps > 1) best.seconds = 0;
  return best;
}
