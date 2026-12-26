import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/supabase/pagedRead";
import { normalize } from "@/lib/fitness/exerciseCatalog";

// ============================================================
// Fiche exercice V2 — point d'entrée unique vers les données "catalogue"
// (exercise_reference + exercise_media + variantes de famille), quelle que
// soit l'origine de l'exercice (Cortex historique, importé du dataset,
// fusionné). Complète useExerciseAnalysis/useExerciseProgression (qui
// restent la source de l'historique utilisateur) sans les remplacer — les
// deux se combinent dans la nouvelle fiche.
//
// Résolution par nom (ilike, sans wildcard = comparaison exacte insensible
// à la casse) : même stratégie que resolveExerciseId
// (services/exerciseResolution.ts), pour rester cohérent avec le reste du
// domaine. Un exercice personnel (`user_exercise_reference`) ne donne que son
// groupe ; un nom inconnu partout donne `null` — la fiche se contente alors des
// données de progression, jamais planter ni inventer de contenu.
// ============================================================

export interface ExerciseMediaItem {
  id: string;
  type: "image" | "gif" | "video";
  url: string;
  isPrimary: boolean;
  attribution: string | null;
}

export interface ExerciseVariantRef {
  id: string;
  name: string;
}

interface ExerciseCatalogEntry {
  category: string | null;
  aliases: string[];
  description: string | null;
  equipment: string | null;
  instructionSteps: string[];
  media: ExerciseMediaItem[];
  variants: ExerciseVariantRef[];
}

function escapeForIlike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

export function useExerciseCatalogEntry(exerciseName: string | null | undefined) {
  return useQuery({
    queryKey: ["fitness", "exercise-catalog-entry", exerciseName ? normalize(exerciseName) : null],
    enabled: !!exerciseName,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<ExerciseCatalogEntry | null> => {
      if (!exerciseName) return null;

      // Colonnes `aliases`/`config`/`family_id`/`is_active` et table
      // `exercise_media` absentes des types générés : cast local, shape
      // décrite explicitement ci-dessous.
      const { data: rawRow, error } = await supabase
        .from("exercise_reference")
        .select(
          "id, name, category, aliases, description, config, family_id, dataset_source, merged_at",
        )
        .eq("discipline_id", "muscu")
        .eq("is_active", true)
        .ilike("name", escapeForIlike(exerciseName.trim()))
        .maybeSingle();
      if (error) throw error;
      if (!rawRow) {
        // Exercice personnel : on en connaît le groupe, rien d'autre (ni média, ni consigne inventée).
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
          media: [],
          variants: [],
        };
      }
      const row = rawRow as {
        id: string;
        name: string;
        category: string | null;
        aliases: string[] | null;
        description: string | null;
        config: Record<string, unknown> | null;
        family_id: string | null;
        dataset_source: string | null;
        merged_at: string | null;
      };

      const config = (row.config ?? {}) as Record<string, unknown>;

      const equipment = typeof config.equipment === "string" ? config.equipment : null;
      const instructionSteps = Array.isArray(config.instruction_steps_fr)
        ? (config.instruction_steps_fr as unknown[]).filter(
            (v): v is string => typeof v === "string",
          )
        : [];

      // Les deux lectures sont paginées : leur cardinalité (médias d'un
      // exercice, variantes d'une famille) est faible aujourd'hui mais
      // n'est bornée par aucune contrainte — s'en remettre au plafond
      // serveur les rendrait tronquables en silence le jour où elle grandit.
      const familyId = row.family_id;
      const [mediaRows, variantRows] = await Promise.all([
        fetchAllRows<{
          id: string;
          media_type: string | null;
          url: string | null;
          is_primary: boolean | null;
          attribution: string | null;
        }>(
          () =>
            supabase
              .from("exercise_media")
              .select("id, media_type, url, is_primary, attribution", { count: "exact" })
              .eq("exercise_reference_id", row.id)
              .order("media_type")
              .order("sort_order")
              .order("id"),
          { label: "exercise_media" },
        ),
        familyId
          ? fetchAllRows<{ id: string; name: string }>(
              () =>
                supabase
                  .from("exercise_reference")
                  .select("id, name", { count: "exact" })
                  .eq("family_id", familyId)
                  .eq("is_active", true)
                  .neq("id", row.id)
                  .order("name")
                  .order("id"),
              { label: "exercise_reference (variantes)" },
            )
          : Promise.resolve([] as Array<{ id: string; name: string }>),
      ]);

      const media: ExerciseMediaItem[] = mediaRows
        .filter((m): m is typeof m & { url: string } => !!m.url)
        .map((m) => ({
          id: m.id,
          type: m.media_type as ExerciseMediaItem["type"],
          url: m.url,
          isPrimary: !!m.is_primary,
          attribution: m.attribution,
        }));

      return {
        category: row.category,
        aliases: row.aliases ?? [],
        description: row.description,
        equipment,
        instructionSteps,
        media,
        variants: variantRows.map((v) => ({ id: v.id, name: v.name })),
      };
    },
  });
}
