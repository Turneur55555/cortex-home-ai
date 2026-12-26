import { useAuth } from "@/hooks/use-auth";
import { useUserMutation } from "@/hooks/useUserMutation";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { logActivity } from "@/lib/activity";
import { readLastKnown, writeLastKnown } from "@/lib/lastKnown";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";

type BodyMeasurementInsert = TablesInsert<"body_tracking">;
type BodyMeasurementUpdate = TablesUpdate<"body_tracking">;

/** Plusieurs années de mesures : à 180, la moitié de l'historique manquait (340 le 25/12/2026). */
const BODY_READ_LIMIT = 1000;

export function useBodyMeasurements() {
  const userId = useAuth().user?.id ?? null;
  const lastKnown = useMemo(
    () => readLastKnown<Tables<"body_tracking">[]>(userId, "body_tracking"),
    [userId],
  );
  return useQuery({
    queryKey: ["body_tracking"],
    initialData: lastKnown?.data,
    initialDataUpdatedAt: lastKnown?.updatedAt,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("body_tracking")
        .select("*")
        .or(
          "weight.not.is.null,body_fat.not.is.null,muscle_mass.not.is.null,chest.not.is.null,waist.not.is.null,hips.not.is.null,left_arm.not.is.null,right_arm.not.is.null,left_thigh.not.is.null,right_thigh.not.is.null,notes.not.is.null",
        )
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(BODY_READ_LIMIT);
      if (error) throw error;
      if (userId) writeLastKnown(userId, "body_tracking", data);
      return data;
    },
    // La balance peut envoyer une pesée pendant que l'app attend derrière (`receive-weigh-in`).
    refetchOnWindowFocus: true,
  });
}

/** Tant qu'aucune pesée n'existe : un poids plausible, pour la silhouette de séance. */
const DEFAULT_BODYWEIGHT_KG = 75;

/** Le dernier poids connu, en kilos. */
export function useBodyweightKg(): number {
  const { data } = useBodyMeasurements();
  return data?.find((m) => m.weight != null)?.weight ?? DEFAULT_BODYWEIGHT_KG;
}

export function useAddBodyMeasurement() {
  return useUserMutation(
    async (userId, input: Omit<BodyMeasurementInsert, "user_id">) => {
      const { error } = await supabase.from("body_tracking").insert({ ...input, user_id: userId });
      if (error) throw error;
    },
    {
      onSuccess: (_result, vars) => {
        logActivity(
          "body",
          vars.weight != null ? `Pesée : ${vars.weight} kg` : "Mensuration ajoutée",
          { date: vars.date },
        );
      },
      success: "Mesure ajoutée",
      invalidates: [["body_tracking"], ["user_activity"], ["activity_streak"]],
    },
  );
}

export function useDeleteBodyMeasurement() {
  return useUserMutation(
    async (userId, id: string) => {
      const { error } = await supabase
        .from("body_tracking")
        .delete()
        .eq("id", id)
        .eq("user_id", userId);
      if (error) throw error;
    },
    { success: "Supprimée", invalidates: [["body_tracking"]] },
  );
}

export function useUpdateBodyMeasurement() {
  return useUserMutation(
    async (userId, { id, patch }: { id: string; patch: BodyMeasurementUpdate }) => {
      const { error } = await supabase
        .from("body_tracking")
        .update(patch)
        .eq("id", id)
        .eq("user_id", userId);
      if (error) throw error;
    },
    { success: "Mesure mise à jour", invalidates: [["body_tracking"]] },
  );
}
