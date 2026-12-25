// ============================================================
// Score de pertinence de l'exercice pour CET utilisateur (domaine pur).
// Combine : caractère polyarticulaire, alignement avec l'objectif, utilité
// pour combler un muscle négligé, et régularité de pratique. Retourne un
// score en étoiles (1..5) + un libellé.
// ============================================================

import { normalize } from "../exerciseCatalog";
import { exerciseDifficulty } from "../exerciseDifficulty";
import type { MuscleId } from "../muscleMapping";
import type { RelevanceLabel, RelevanceScore, TrainingObjective } from "./types";

interface RelevanceInput {
  exerciseName: string;
  objective: TrainingObjective;
  isGenericModel: boolean;
  /** Muscles principaux actuellement négligés (retard de fréquence). */
  neglectedPrimary: ReadonlyArray<MuscleId>;
  sessionCount: number;
  progressing: boolean;
}

function labelFor(stars: number): RelevanceLabel {
  if (stars >= 5) return "essentiel";
  if (stars === 4) return "recommande";
  if (stars === 3) return "secondaire";
  return "peu_pertinent";
}

/** Bonus ou malus selon l'alignement de l'exercice avec l'objectif. */
function objectiveFit(name: string, objective: TrainingObjective, compound: boolean): number {
  const n = normalize(name);
  switch (objective) {
    case "force":
      return compound ? 1 : -1;
    case "hypertrophie":
      return 0.5;
    case "seche":
    case "general":
      return compound ? 0.5 : 0;
    case "endurance":
      return /squat|fente|presse|rowing|traction|developpe/.test(n) ? 0.5 : 0;
    case "posture":
      return /row|rowing|face.?pull|oiseau|rear|extension.?lombaire|good.?morning|traction|tirage|gainage|planche/.test(
        n,
      )
        ? 1
        : -0.5;
  }
}

/** Toujours renseigné, même en modèle générique où la pertinence reste modérée. */
export function computeRelevance(input: RelevanceInput): RelevanceScore {
  const compound = exerciseDifficulty(input.exerciseName) >= 1.4;
  let score = 3 + objectiveFit(input.exerciseName, input.objective, compound);
  if (compound) score += 1;
  // Comble un muscle négligé : plus pertinent ici et maintenant.
  if (input.neglectedPrimary.length > 0) score += 0.5;
  // Pratiqué régulièrement et en progrès : mérite d'être gardé.
  if (input.sessionCount >= 4 && input.progressing) score += 0.5;
  if (input.isGenericModel) score = Math.min(score, 3);

  const stars = Math.max(1, Math.min(5, Math.round(score)));
  return { stars, label: labelFor(stars) };
}
