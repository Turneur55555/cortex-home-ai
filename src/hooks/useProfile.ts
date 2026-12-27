import { useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useLastKnown } from "@/hooks/useLastKnown";
import { writeLastKnown } from "@/lib/lastKnown";
import { fetchProfile, updateProfile, type ProfileRow } from "@/services/profile";

// Clé incluant l'uid pour que chaque utilisateur ait son propre cache.
// (vidée globalement au logout par queryClient.clear() dans use-auth.tsx)
const PROFILE_BASE_QK = ["profile"] as const;
const profileQK = (uid: string) => [...PROFILE_BASE_QK, uid] as const;

export function useProfile(fallback: string) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const qk = user ? profileQK(user.id) : PROFILE_BASE_QK;

  const { data: row } = useQuery({
    ...useLastKnown<ProfileRow | null>("profile"),
    queryKey: qk,
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const profile = await fetchProfile(user!.id);
      writeLastKnown(user!.id, "profile", profile);
      return profile;
    },
  });

  // Source unique : users_profiles.display_name
  // Fallback contrôlé : email-prefix uniquement si null
  const pseudo = row?.display_name?.trim() || fallback;
  const avatarUrl = row?.avatar_url ?? null;

  const { mutateAsync, isPending } = useMutation({
    mutationFn: (patch: Partial<ProfileRow>) => updateProfile(user!.id, patch),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: qk });
      const prev = qc.getQueryData<ProfileRow | null>(qk);
      qc.setQueryData<ProfileRow | null>(qk, (old) => ({
        ...(old ?? { display_name: null, avatar_url: null }),
        ...patch,
      }));
      return { prev };
    },
    onError: (_err, _patch, ctx) => {
      if (ctx !== undefined) qc.setQueryData<ProfileRow | null>(qk, ctx.prev ?? null);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: qk }),
  });

  const updatePseudo = useCallback(
    (next: string) => mutateAsync({ display_name: next.trim() }),
    [mutateAsync],
  );
  const updateAvatar = useCallback(
    (url: string) => mutateAsync({ avatar_url: url }),
    [mutateAsync],
  );

  return { pseudo, avatarUrl, updatePseudo, updateAvatar, isPending };
}
