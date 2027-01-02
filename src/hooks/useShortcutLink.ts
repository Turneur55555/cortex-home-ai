import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useUserMutation } from "@/hooks/useUserMutation";
import { supabase } from "@/integrations/supabase/client";
import { newPersonalAddress, type PersonalAddress } from "@/lib/health/personalAddress";
import { readLastKnown, writeLastKnown } from "@/lib/lastKnown";

/** Ce que chaque raccourci remplit : sa table d'adresses, et les écrans à relire après un envoi. */
const SHORTCUTS = {
  "receive-scan": {
    table: "scan_links",
    stored: "scan_address",
    fills: ["body_scans", "body_tracking", "documents"],
  },
  "receive-activity": {
    table: "activity_links",
    stored: "activity_address",
    fills: ["daily_activity"],
  },
} as const;
const OFFLINE = () => "Impossible pour l'instant : vérifie ta connexion.";

/**
 * Les adresses où un raccourci de l'iPhone envoie, et ce que dit le dernier envoi. Un compte peut en
 * avoir plusieurs : en créer une sur un autre appareil n'éteint pas le raccourci déjà installé.
 */
export function useShortcutLink(receiver: keyof typeof SHORTCUTS) {
  const { table, stored: storedKey, fills } = SHORTCUTS[receiver];
  const queryKey = [table];
  const userId = useAuth().user?.id ?? null;
  const qc = useQueryClient();
  const { data: links, isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from(table)
        .select("key_hash, last_received_at, last_message")
        .order("last_received_at", { ascending: false, nullsFirst: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
    // On règle le raccourci dans une autre app : au retour, l'écran dit si l'envoi est arrivé.
    refetchOnWindowFocus: "always",
    refetchInterval: (query) =>
      query.state.data?.[0] && !query.state.data[0].last_received_at ? 5_000 : false,
  });

  const last = links?.[0]?.last_received_at ? links[0] : null;
  const receivedAt = last?.last_received_at;
  useEffect(() => {
    if (!receivedAt) return;
    for (const key of fills) {
      void qc.invalidateQueries({ queryKey: [key] });
    }
  }, [receivedAt, qc, fills]);

  const create = useUserMutation(
    async (userId) => {
      const personal = await newPersonalAddress(receiver);
      const { error } = await supabase
        .from(table)
        .insert({ user_id: userId, key_hash: personal.keyHash });
      if (error) throw error;
      writeLastKnown(userId, storedKey, personal);
    },
    { errorMessage: OFFLINE, invalidates: [queryKey] },
  );

  const remove = useUserMutation(
    async (userId) => {
      const { error } = await supabase.from(table).delete().eq("user_id", userId);
      if (error) throw error;
    },
    { success: "Réception coupée", errorMessage: OFFLINE, invalidates: [queryKey] },
  );

  // La base ne connaît que les empreintes : une adresse ne se relit que sur l'appareil qui l'a créée.
  const stored = readLastKnown<PersonalAddress>(userId, storedKey)?.data;
  return {
    isLoading,
    /** Au moins une adresse existe, sur cet appareil ou un autre. */
    isSet: (links?.length ?? 0) > 0,
    /** Le dernier envoi reçu ; `null` tant qu'aucun n'est arrivé. */
    last,
    address: links?.some(({ key_hash }) => key_hash === stored?.keyHash) ? stored!.address : null,
    create,
    remove,
  };
}

export type ShortcutLink = ReturnType<typeof useShortcutLink>;
