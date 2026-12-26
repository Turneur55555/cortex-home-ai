import { callFunction } from "@/lib/callFunction";
import type { ExerciseCandidate } from "@/lib/fitness/exerciseCandidates";

export interface ExerciseSuggestion {
  name: string;
  group: string;
  confidence: number;
  reason?: string;
}

/** Trois propositions, le joueur choisit : la demande de Nathan (26/12/2026). */
const MOST_SUGGESTIONS = 3;

/** Quel exercice voit-on sur cette image ? La réponse est toujours prise parmi `candidates`. */
export async function suggestExercises(
  image: { b64: string; mime: string },
  candidates: readonly ExerciseCandidate[],
): Promise<{ suggestions: ExerciseSuggestion[]; machine: string | null }> {
  const answer = await callFunction<{
    suggestions?: ExerciseSuggestion[];
    detected_machine?: string;
  }>(
    "scan-exercise",
    { image_base64: image.b64, mime_type: image.mime, catalog: candidates },
    "Pas de réponse. Vérifie ta connexion.",
  );
  return {
    suggestions: (answer?.suggestions ?? []).slice(0, MOST_SUGGESTIONS),
    machine: answer?.detected_machine ?? null,
  };
}
