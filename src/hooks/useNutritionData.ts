import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase as supabaseTyped } from "@/integrations/supabase/client";
import { useUserMutation } from "@/hooks/useUserMutation";
import { useAuth } from "@/hooks/use-auth";
import { logActivity } from "@/lib/activity";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { createOfflineRepository, hydrateEntitiesFromServer } from "@/lib/offline/repository";
import { getIsOnline } from "@/lib/offline/networkStatus";
import { OFFLINE_FIRST_QUERY_OPTIONS } from "@/lib/offline/offlineQuery";

const supabase = supabaseTyped as any;

/**
 * CRUD du Journal Nutrition (react-query) — offline-first (cf.
 * src/lib/offline/), même pattern que `useRecipes.ts`/`use-nutrition-
 * favorites.ts` : lecture/écriture toujours locales (IndexedDB) d'abord,
 * synchronisation vers Supabase en arrière-plan via la sync queue. Le champ
 * `recipe_id` (FK vers `recipes`, elle-même offline) est conservé tel quel
 * dans le patch/insert sans résolution bloquante côté client — une entrée
 * journal référençant une recette pas encore synchronisée reste cohérente
 * localement, la FK réelle se vérifie côté serveur à la synchronisation.
 */

/**
 * Colonnes présentes en base (projet bcwfvpwxzlmkxobvbtzp) mais absentes du
 * `types.ts` généré (dérive documentée, cf. src/integrations/supabase/db.ts).
 */
type NutritionRow = Tables<"nutrition"> & {
  updated_at?: string;
  recipe_id?: string | null;
};

/** Insert journal nutrition — `recipe_id` inclus (voir NutritionRow). */
type NutritionInsert = Omit<TablesInsert<"nutrition">, "user_id"> & {
  recipe_id?: string | null;
};

const nutritionRepo = createOfflineRepository<NutritionRow>("nutrition");

export function useNutrition(date: string) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: ["nutrition", date],
    enabled: !!userId,
    staleTime: 30_000,
    queryFn: async (): Promise<NutritionRow[]> => {
      if (!userId) return [];
      if (getIsOnline()) {
        try {
          const { data, error } = await supabase
            .from("nutrition")
            .select("*")
            .eq("user_id", userId)
            .eq("date", date)
            .order("created_at", { ascending: true });
          if (!error && data) {
            await hydrateEntitiesFromServer("nutrition", userId, data as NutritionRow[]);
          }
        } catch {
          // Hors ligne ou erreur réseau : on continue avec le store local.
        }
      }
      const local = await nutritionRepo.list(userId);
      return local
        .filter((r) => r.date === date)
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
  });
}

/**
 * Journaux nutrition sur une plage de dates (inclusive) — utilisé par le
 * moteur TDEE observé (lib/fitness/adaptiveTdee.ts) pour mesurer la
 * couverture nutritionnelle sur plusieurs semaines. Laissée volontairement
 * en ligne uniquement (pas de repository offline) : ce moteur analyse des
 * tendances sur plusieurs semaines et n'a de sens qu'avec les données
 * effectivement synchronisées côté serveur — un calcul TDEE sur un sous-
 * ensemble local partiel/pas encore réconcilié serait trompeur. Ne réutilise
 * pas `useNutrition` (une seule date) : une requête par plage évite N
 * allers-retours. Ne récupère que les colonnes nécessaires au moteur.
 */
export function useNutritionRange(startDate: string, endDate: string) {
  return useQuery({
    queryKey: ["nutrition_range", startDate, endDate],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("nutrition")
        // `meal` : la complétude d'une journée (dîner saisi) en dépend —
        // lib/nutrition/dayCompletion.ts.
        .select("date, meal, calories")
        .gte("date", startDate)
        .lte("date", endDate);
      if (error) throw error;
      return data;
    },
  });
}

export function useAddNutrition() {
  return useUserMutation(
    async (userId, input: NutritionInsert) => {
      return nutritionRepo.create(
        userId,
        input as unknown as Omit<NutritionRow, "id" | "user_id" | "created_at" | "updated_at">,
      );
    },
    {
      onSuccess: (_result, vars) => {
        logActivity("meal", `Repas ajouté : ${vars.name ?? "aliment"}`, { date: vars.date });
      },
      success: "Repas ajouté",
      invalidates: (_result, vars) => [
        ["nutrition", vars.date],
        ["user_activity"],
        ["activity_streak"],
      ],
    },
  );
}

/**
 * Ajoute plusieurs aliments d'un coup et renvoie les lignes créées (pour
 * permettre « Annuler »). `silent` : pas de toast de succès générique —
 * l'appelant affiche le sien.
 */
export function useAddNutritionBatch(options: { silent?: boolean } = {}) {
  const qc = useQueryClient();
  const silent = options.silent ?? false;
  return useUserMutation(
    async (
      userId,
      inputs: Array<Omit<TablesInsert<"nutrition">, "user_id">>,
    ): Promise<NutritionRow[]> => {
      if (inputs.length === 0) return [];
      const created: NutritionRow[] = [];
      for (const input of inputs) {
        created.push(
          await nutritionRepo.create(
            userId,
            input as unknown as Omit<NutritionRow, "id" | "user_id" | "created_at" | "updated_at">,
          ),
        );
      }
      return created;
    },
    {
      onSuccess: (_result, vars) => {
        const n = vars.length;

        if (!silent) toast.success(`${n} aliment${n > 1 ? "s" : ""} ajouté${n > 1 ? "s" : ""}`);

        const date = vars[0]?.date as string | undefined;

        if (date) {
          logActivity("meal", `${n} aliment${n > 1 ? "s" : ""} ajouté${n > 1 ? "s" : ""}`, {
            date,
          });
          qc.invalidateQueries({ queryKey: ["nutrition", date] });
        }
      },
      invalidates: [
        ["nutrition_habits"],
        ["nutrition_full_history"],
        ["user_activity"],
        ["activity_streak"],
      ],
    },
  );
}

export function useDeleteNutrition() {
  return useUserMutation(
    async (userId, id: string) => {
      await nutritionRepo.remove(id, userId);
    },
    { invalidates: [["nutrition"]] },
  );
}

export function useUpdateNutrition() {
  return useUserMutation(
    async (
      userId,
      {
        id,
        patch,
      }: {
        id: string;
        patch: TablesUpdate<"nutrition">;
        date: string;
      },
    ) => {
      await nutritionRepo.update(id, userId, patch as Partial<NutritionRow>);
    },
    { invalidates: (_result, vars) => [["nutrition", vars.date]] },
  );
}

export function useCopyNutritionDay() {
  return useUserMutation(
    async (userId, { from, to }: { from: string; to: string }) => {
      if (from === to) throw new Error("Choisis un autre jour à copier");
      const all = await nutritionRepo.list(userId);
      const rows = all.filter((r) => r.date === from);
      if (rows.length === 0) throw new Error("Aucun repas à copier ce jour-là");
      for (const r of rows) {
        const { id: _id, user_id: _uid, created_at: _ca, updated_at: _ua, ...rest } = r;
        await nutritionRepo.create(userId, { ...rest, date: to, entry_source: "copy" } as Omit<
          NutritionRow,
          "id" | "user_id" | "created_at" | "updated_at"
        >);
      }
      return rows.length;
    },
    {
      success: (n) => `${n} repas copiés`,
      invalidates: (_result, vars) => [["nutrition", vars.to]],
    },
  );
}

/** Supprime tous les aliments d'un repas (date + slug) d'un coup. */
export function useDeleteNutritionMeal() {
  return useUserMutation(
    async (userId, { date, meal }: { date: string; meal: string }) => {
      const all = await nutritionRepo.list(userId);
      const rows = all.filter((r) => r.date === date && r.meal === meal);
      for (const r of rows) {
        await nutritionRepo.remove(r.id, userId);
      }
      return rows.length;
    },
    {
      success: (n) => `Repas supprimé (${n} aliment${n > 1 ? "s" : ""})`,
      invalidates: (_result, vars) => [["nutrition", vars.date], ["nutrition"]],
    },
  );
}

/** Copie uniquement le repas correspondant (petit-dej, déjeuner…) d'un autre jour. */
export function useCopyNutritionMeal() {
  return useUserMutation(
    async (userId, { from, to, meal }: { from: string; to: string; meal: string }) => {
      const all = await nutritionRepo.list(userId);
      const rows = all.filter((r) => r.date === from && r.meal === meal);
      if (rows.length === 0) throw new Error("Aucun aliment à copier pour ce repas");
      for (const r of rows) {
        const { id: _id, user_id: _uid, created_at: _ca, updated_at: _ua, ...rest } = r;
        await nutritionRepo.create(userId, { ...rest, date: to, entry_source: "copy" } as Omit<
          NutritionRow,
          "id" | "user_id" | "created_at" | "updated_at"
        >);
      }
      return rows.length;
    },
    {
      success: (n) => `${n} aliment${n > 1 ? "s" : ""} copié${n > 1 ? "s" : ""}`,
      invalidates: (_result, vars) => [["nutrition", vars.to]],
    },
  );
}
