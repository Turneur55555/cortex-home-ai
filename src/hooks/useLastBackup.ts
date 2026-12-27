import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

/** Une sauvegarde par semaine : au-delà de huit jours, un dimanche a été sauté. */
const LATE_AFTER_MS = 8 * 86_400_000;

/** La dernière copie complète, faite par la base chaque dimanche (`run_weekly_backups`). */
export function useLastBackup() {
  const userId = useAuth().user?.id ?? null;
  return useQuery({
    queryKey: ["last_backup", userId],
    enabled: !!userId,
    staleTime: 60 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_backups")
        .select("created_at")
        .eq("user_id", userId!)
        // La même table garde aussi l'état d'avant une correction ; seule la copie complète n'a pas de nom.
        .is("payload->>kind", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        createdAt: data.created_at,
        late: Date.now() - Date.parse(data.created_at) > LATE_AFTER_MS,
      };
    },
  });
}
