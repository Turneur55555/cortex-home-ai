import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { normalize } from "@/lib/fitness/exerciseCatalog";

/** Ce que la bibliothèque dit d'un exercice : son geste, ses étapes, son matériel. */
export interface ExerciseCatalogEntry {
  category: string | null;
  aliases: string[];
  description: string | null;
  equipment: string | null;
  instructionSteps: string[];
  picture: { url: string; credit: string | null } | null;
}

function escapeForIlike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

/**
 * Cherche par nom exact, sans tenir compte des majuscules. Un exercice personnel ne donne que son groupe, un nom inconnu
 * partout donne `null` : la page se contente alors des séances, elle n'invente rien.
 */
export function useExerciseCatalogEntry(exerciseName: string) {
  return useQuery({
    queryKey: ["fitness", "exercise-catalog-entry", normalize(exerciseName)],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<ExerciseCatalogEntry | null> => {
      const { data: row, error } = await supabase
        .from("exercise_reference")
        .select("id, category, aliases, description, config")
        .eq("discipline_id", "muscu")
        .eq("is_active", true)
        .ilike("name", escapeForIlike(exerciseName.trim()))
        .maybeSingle();
      if (error) throw error;
      if (!row) {
        const { data: own, error: ownError } = await supabase
          .from("user_exercise_reference")
          .select("category")
          .eq("discipline_id", "muscu")
          .ilike("name", escapeForIlike(exerciseName.trim()))
          .maybeSingle();
        if (ownError) throw ownError;
        if (!own) return null;
        return {
          category: own.category,
          aliases: [],
          description: null,
          equipment: null,
          instructionSteps: [],
          picture: null,
        };
      }
      const { data: media, error: mediaError } = await supabase
        .from("exercise_media")
        .select("url, attribution")
        .eq("exercise_reference_id", row.id)
        .order("is_primary", { ascending: false })
        .order("sort_order")
        .limit(1)
        .maybeSingle();
      if (mediaError) throw mediaError;

      const config = (row.config ?? {}) as Record<string, unknown>;
      const steps = Array.isArray(config.instruction_steps_fr) ? config.instruction_steps_fr : [];
      return {
        category: row.category,
        aliases: row.aliases ?? [],
        description: row.description,
        equipment: typeof config.equipment === "string" ? config.equipment : null,
        instructionSteps: steps.filter((step): step is string => typeof step === "string"),
        picture: media?.url ? { url: media.url, credit: media.attribution } : null,
      };
    },
  });
}
