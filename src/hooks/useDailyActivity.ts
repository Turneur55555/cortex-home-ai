import { useUserMutation } from "@/hooks/useUserMutation";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  mergeDailyActivityRows,
  type DailyActivityRow,
  type MergedDailyActivity,
} from "@/lib/fitness/dailyActivity";

const SELECT_COLUMNS = "date, source, steps, active_calories, avg_hr, resting_hr, hrv_ms";

/** Relevés de l'utilisateur, du plus récent au plus ancien ; une panne vaut « aucun relevé ». */
async function readActivity(from: string, to: string, limit: number): Promise<DailyActivityRow[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from("daily_activity")
    .select(SELECT_COLUMNS)
    .eq("user_id", user.id)
    .gte("date", from)
    .lte("date", to)
    .order("date", { ascending: false })
    .limit(limit);
  return data ?? [];
}

/** Un relevé par source et par date : l'import Apple Santé et la saisie manuelle, avec de la marge. */
const MAX_SOURCES = 4;
const FIRST_DAY = "0001-01-01";
const LAST_DAY = "9999-12-31";

/**
 * Dernier relevé connu, import et saisie confondus : la saisie l'emporte champ par champ
 * (`mergeDailyActivityRows`).
 */
export function useLatestActivity() {
  return useQuery({
    queryKey: ["daily_activity", "latest"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<MergedDailyActivity | null> => {
      const rows = await readActivity(FIRST_DAY, LAST_DAY, MAX_SOURCES);
      return mergeDailyActivityRows(rows.filter((r) => r.date === rows[0].date));
    },
  });
}

/** Relevé d'une date précise ; `null` sans relevé ce jour-là, jamais celui d'un autre jour. */
export function useActivityForDate(dateYMD: string) {
  return useQuery({
    queryKey: ["daily_activity", "date", dateYMD],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<MergedDailyActivity | null> =>
      mergeDailyActivityRows(await readActivity(dateYMD, dateYMD, MAX_SOURCES)),
  });
}

/** Fréquence cardiaque de repos par jour, référence personnelle de `evaluateSystemicRecovery`. */
export function useRestingHrHistory(days = 60) {
  return useQuery({
    queryKey: ["daily_activity", "resting_hr_history", days],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Array<{ date: string; restingHr: number }>> => {
      const since = new Date();
      since.setUTCDate(since.getUTCDate() - days);
      const rows = await readActivity(
        since.toISOString().slice(0, 10),
        LAST_DAY,
        (days + 2) * MAX_SOURCES,
      );
      return [...new Set(rows.map((r) => r.date))].flatMap((date) => {
        const restingHr = mergeDailyActivityRows(rows.filter((r) => r.date === date))?.restingHr;
        return restingHr ? { date, restingHr: restingHr.value } : [];
      });
    },
  });
}

interface ManualDailyActivityInput {
  date: string;
  steps?: number | null;
  restingHr?: number | null;
  hrvMs?: number | null;
}

/**
 * Saisie manuelle Cortex-native (Phase 10 §5/§6/§7) — jamais un import
 * Apple Health requis. Upsert PARTIEL (seuls les champs fournis sont
 * envoyés) sur `(user_id, date, source="manual")` : ne réécrit jamais à
 * `null` un champ déjà renseigné une autre fois pour la même date (ex.
 * ajouter les pas aujourd'hui ne doit pas effacer la FC repos déjà saisie
 * ce même jour).
 */
export function useUpsertManualDailyActivity() {
  return useUserMutation(
    async (userId, input: ManualDailyActivityInput) => {
      const patch = {
        user_id: userId,
        date: input.date,
        source: "manual",
        ...(input.steps !== undefined ? { steps: input.steps } : {}),
        ...(input.restingHr !== undefined ? { resting_hr: input.restingHr } : {}),
        ...(input.hrvMs !== undefined ? { hrv_ms: input.hrvMs } : {}),
      };
      const { error } = await supabase
        .from("daily_activity")
        .upsert(patch, { onConflict: "user_id,date,source" });
      if (error) throw error;
    },
    { success: "Enregistré", invalidates: [["daily_activity"]] },
  );
}
