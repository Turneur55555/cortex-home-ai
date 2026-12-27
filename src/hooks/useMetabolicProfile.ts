import { useLastKnown } from "@/hooks/useLastKnown";
import { useUserMutation } from "@/hooks/useUserMutation";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isBiologicalSex, type BiologicalSex } from "@/lib/fitness/metabolism";
import { isNeatActivityLevel, type NeatActivityLevel } from "@/lib/fitness/neat";
import { writeLastKnown } from "@/lib/lastKnown";

interface MetabolicProfile {
  sex: BiologicalSex | null;
  age: number | null;
  /** Catégorie métier stable (voir lib/fitness/neat.ts) — jamais un coefficient numérique. */
  activity_level: NeatActivityLevel | null;
}

/**
 * Profil métabolique (âge/sexe/niveau d'activité) — table `metabolic_profile`.
 * Ne stocke ni poids ni taille : réutilisés depuis `body_tracking` /
 * `user_preferences.height_cm`, déjà disponibles ailleurs dans Cortex.
 */
export function useMetabolicProfile() {
  return useQuery({
    ...useLastKnown<MetabolicProfile | null>("metabolic_profile"),
    queryKey: ["metabolic_profile"],
    staleTime: 60_000,
    queryFn: async (): Promise<MetabolicProfile | null> => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      const { data, error } = await supabase
        .from("metabolic_profile")
        .select("sex, age, activity_level")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const profile: MetabolicProfile = {
        sex: isBiologicalSex(data.sex) ? data.sex : null,
        age: data.age,
        activity_level: isNeatActivityLevel(data.activity_level) ? data.activity_level : null,
      };
      writeLastKnown(user.id, "metabolic_profile", profile);
      return profile;
    },
  });
}

interface MetabolicProfileInput {
  sex: BiologicalSex;
  age: number;
  /** Catégorie d'activité quotidienne HORS SPORT (voir lib/fitness/neat.ts) — optionnel. */
  activityLevel?: NeatActivityLevel | null;
}

export function useUpsertMetabolicProfile() {
  return useUserMutation(
    async (userId, input: MetabolicProfileInput) => {
      const { error } = await supabase.from("metabolic_profile").upsert(
        {
          user_id: userId,
          sex: input.sex,
          age: input.age,
          activity_level: input.activityLevel ?? null,
        },
        { onConflict: "user_id" },
      );
      if (error) throw error;
    },
    { success: "Profil métabolique enregistré", invalidates: [["metabolic_profile"]] },
  );
}
