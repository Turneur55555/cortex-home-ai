import { useMutation } from "@tanstack/react-query";
import { fetchFullExerciseCatalog } from "@/hooks/useExerciseCatalog";
import { exerciseCandidates } from "@/lib/fitness/exerciseCandidates";
import { suggestExercises } from "@/services/exerciseSuggestion";

/**
 * Demande à l'IA quel exercice le joueur vient de faire devant la caméra. Rien ne part sans qu'il
 * l'ait demandé.
 */
export function useExerciseSuggestions() {
  return useMutation({
    mutationFn: async ({ strip, practised }: { strip: string; practised: readonly string[] }) => {
      const catalog = await fetchFullExerciseCatalog().catch(() => {
        throw new Error("Pas de réponse. Vérifie ta connexion.");
      });
      const image = { b64: strip.split(",")[1] ?? "", mime: "image/jpeg" };
      const candidates = exerciseCandidates(catalog, practised);
      const { suggestions } = await suggestExercises(image, candidates);
      if (suggestions.length === 0) throw new Error("Je ne reconnais pas cet exercice.");
      return suggestions;
    },
  });
}
