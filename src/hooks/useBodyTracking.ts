import { useUserMutation } from "@/hooks/useUserMutation";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { logActivity } from "@/lib/activity";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";

/**
 * Colonnes de `body_tracking` présentes en base mais pas encore dans les types
 * générés (voir src/integrations/supabase/db.ts).
 */
type BodyMeasurementDriftColumns = {
  body_fat_method: string | null;
  body_fat_formula: string | null;
  body_fat_min_percent: number | null;
  body_fat_max_percent: number | null;
  body_fat_height_cm: number | null;
  body_fat_sex: string | null;
  neck: number | null;
};

type BodyMeasurementRow = Tables<"body_tracking"> & BodyMeasurementDriftColumns;
type BodyMeasurementInsert = TablesInsert<"body_tracking"> & Partial<BodyMeasurementDriftColumns>;
type BodyMeasurementUpdate = TablesUpdate<"body_tracking"> & Partial<BodyMeasurementDriftColumns>;

export function useBodyMeasurements() {
  return useQuery({
    queryKey: ["body_tracking"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("body_tracking")
        .select("*")
        .or(
          "weight.not.is.null,body_fat.not.is.null,muscle_mass.not.is.null,chest.not.is.null,waist.not.is.null,hips.not.is.null,left_arm.not.is.null,right_arm.not.is.null,left_thigh.not.is.null,right_thigh.not.is.null,notes.not.is.null",
        )
        .order("date", { ascending: false })
        .limit(180);
      if (error) throw error;
      return (data ?? []) as BodyMeasurementRow[];
    },
  });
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
      const { error } = await supabase.from("body_tracking").delete().eq("id", id).eq("user_id", userId);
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
