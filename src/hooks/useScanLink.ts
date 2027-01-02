import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useUserMutation } from "@/hooks/useUserMutation";
import { supabase } from "@/integrations/supabase/client";
import { newPersonalAddress, type PersonalAddress } from "@/lib/health/personalAddress";
import { readLastKnown, writeLastKnown } from "@/lib/lastKnown";

const QUERY_KEY = ["scan_links"];
const STORED = "scan_address";
const OFFLINE = () => "Impossible pour l'instant : vérifie ta connexion.";

/**
 * Les adresses qui reçoivent un scan partagé depuis l'iPhone, et ce que dit le dernier envoi. Un compte
 * peut en avoir plusieurs : en créer une sur un autre appareil n'éteint pas le raccourci déjà installé.
 */
export function useScanLink() {
  const userId = useAuth().user?.id ?? null;
  const qc = useQueryClient();
  const { data: links, isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("scan_links")
        .select("key_hash, last_received_at, last_message")
        .order("last_received_at", { ascending: false, nullsFirst: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
    // On règle le raccourci dans une autre app : au retour, l'écran dit si le scan est arrivé.
    refetchOnWindowFocus: "always",
    refetchInterval: (query) =>
      query.state.data?.[0] && !query.state.data[0].last_received_at ? 5_000 : false,
  });

  const last = links?.[0]?.last_received_at ? links[0] : null;
  const receivedAt = last?.last_received_at;
  useEffect(() => {
    if (!receivedAt) return;
    for (const key of ["body_scans", "body_tracking", "documents"]) {
      void qc.invalidateQueries({ queryKey: [key] });
    }
  }, [receivedAt, qc]);

  const create = useUserMutation(
    async (userId) => {
      const personal = await newPersonalAddress("receive-scan");
      const { error } = await supabase
        .from("scan_links")
        .insert({ user_id: userId, key_hash: personal.keyHash });
      if (error) throw error;
      writeLastKnown(userId, STORED, personal);
    },
    { errorMessage: OFFLINE, invalidates: [QUERY_KEY] },
  );

  const remove = useUserMutation(
    async (userId) => {
      const { error } = await supabase.from("scan_links").delete().eq("user_id", userId);
      if (error) throw error;
    },
    { success: "Réception coupée", errorMessage: OFFLINE, invalidates: [QUERY_KEY] },
  );

  // La base ne connaît que les empreintes : une adresse ne se relit que sur l'appareil qui l'a créée.
  const stored = readLastKnown<PersonalAddress>(userId, STORED)?.data;
  return {
    isLoading,
    /** Au moins une adresse existe, sur cet appareil ou un autre. */
    isSet: (links?.length ?? 0) > 0,
    /** Le dernier scan reçu ; `null` tant qu'aucun n'est arrivé. */
    last,
    address: links?.some(({ key_hash }) => key_hash === stored?.keyHash) ? stored!.address : null,
    create,
    remove,
  };
}
