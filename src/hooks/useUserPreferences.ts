import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useLastKnown } from "@/hooks/useLastKnown";
import { writeLastKnown } from "@/lib/lastKnown";

interface UserPreferences {
  animations_enabled: boolean;
  height_cm: number | null;
}

const DEFAULTS: UserPreferences = {
  animations_enabled: true,
  height_cm: null,
};

export function useUserPreferences() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const qk = ["user_preferences", user?.id] as const;

  const query = useQuery({
    ...useLastKnown<UserPreferences>("user_preferences"),
    queryKey: qk,
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async (): Promise<UserPreferences> => {
      const { data, error } = await supabase
        .from("user_preferences")
        .select("animations_enabled, height_cm")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      const prefs = (data as UserPreferences | null) ?? DEFAULTS;
      writeLastKnown(user!.id, "user_preferences", prefs);
      return prefs;
    },
  });

  const update = useMutation({
    mutationFn: async (patch: Partial<UserPreferences>) => {
      const next = { ...(query.data ?? DEFAULTS), ...patch };
      const { error } = await supabase
        .from("user_preferences")
        .upsert({ ...next, user_id: user!.id }, { onConflict: "user_id" });
      if (error) throw error;
      return next;
    },
    onSuccess: (next) => {
      writeLastKnown(user!.id, "user_preferences", next);
      qc.setQueryData(qk, next);
    },
    onError: () => toast.error("Impossible de mettre à jour les préférences"),
  });

  const safeUpdate = (patch: Partial<UserPreferences>) =>
    update.mutateAsync(patch).catch(() => {
      /* handled by onError */
    });

  return {
    prefs: query.data ?? DEFAULTS,
    isLoading: query.isLoading,
    update: safeUpdate,
  };
}
