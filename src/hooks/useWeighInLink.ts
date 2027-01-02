import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useUserMutation } from "@/hooks/useUserMutation";
import { supabase } from "@/integrations/supabase/client";
import { newPersonalAddress, type PersonalAddress } from "@/lib/health/personalAddress";
import { readLastKnown, writeLastKnown } from "@/lib/lastKnown";

const QUERY_KEY = ["weigh_in_link"];
const STORED = "weigh_in_address";
const OFFLINE = () => "Impossible pour l'instant : vérifie ta connexion.";

/** L'adresse qui reçoit les pesées de la balance, et ce que dit le dernier envoi de l'iPhone. */
export function useWeighInLink() {
  const userId = useAuth().user?.id ?? null;
  const qc = useQueryClient();
  const { data: link, isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("weigh_in_links")
        .select("key_hash, last_sample_at, last_received_at, last_message")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    // On règle le raccourci dans une autre app : au retour, l'écran dit si la pesée est arrivée.
    refetchOnWindowFocus: "always",
    refetchInterval: (query) =>
      query.state.data && !query.state.data.last_received_at ? 5_000 : false,
  });

  const receivedAt = link?.last_received_at;
  useEffect(() => {
    if (receivedAt) void qc.invalidateQueries({ queryKey: ["body_tracking"] });
  }, [receivedAt, qc]);

  const create = useUserMutation(
    async (userId) => {
      const personal = await newPersonalAddress("receive-weigh-in");
      const { error } = await supabase.from("weigh_in_links").upsert({
        user_id: userId,
        key_hash: personal.keyHash,
        time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        last_received_at: null,
        last_message: null,
      });
      if (error) throw error;
      writeLastKnown(userId, STORED, personal);
    },
    { errorMessage: OFFLINE, invalidates: [QUERY_KEY] },
  );

  const remove = useUserMutation(
    async (userId) => {
      const { error } = await supabase.from("weigh_in_links").delete().eq("user_id", userId);
      if (error) throw error;
    },
    {
      success: "Réception coupée",
      errorMessage: OFFLINE,
      invalidates: [QUERY_KEY],
    },
  );

  // La base ne connaît que l'empreinte : l'adresse ne se relit que sur l'appareil qui l'a créée.
  const stored = readLastKnown<PersonalAddress>(userId, STORED)?.data;
  return {
    link: link ?? null,
    isLoading,
    address: stored && stored.keyHash === link?.key_hash ? stored.address : null,
    create,
    remove,
  };
}
