import { supabase } from "@/integrations/supabase/client";

export interface ProfileRow {
  display_name: string | null;
  avatar_url: string | null;
}

export async function fetchProfile(userId: string): Promise<ProfileRow | null> {
  const { data, error } = await supabase
    .from("users_profiles")
    .select("display_name, avatar_url")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return (data as ProfileRow | null) ?? null;
}

/** Enregistre le pseudo ou l'avatar (en base : partagés entre les appareils). */
export async function updateProfile(userId: string, patch: Partial<ProfileRow>): Promise<void> {
  if (patch.display_name != null) {
    const length = patch.display_name.length;
    if (length < 3 || length > 20) {
      throw new Error("Le pseudo doit faire entre 3 et 20 caractères.");
    }
  }
  const { error } = await supabase
    .from("users_profiles")
    .upsert({ id: userId, ...patch }, { onConflict: "id" });
  if (error) throw error;

  // Métadonnées d'authentification : recopie sans attendre, un échec est sans conséquence.
  if (patch.display_name != null) {
    void supabase.auth
      .updateUser({ data: { display_name: patch.display_name } })
      .catch(() => undefined);
  }
}
