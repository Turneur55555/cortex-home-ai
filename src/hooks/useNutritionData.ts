import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useUserMutation } from "@/hooks/useUserMutation";
import { useAuth } from "@/hooks/use-auth";
import { logActivity } from "@/lib/activity";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { createOfflineRepository } from "@/lib/offline/repository";
import { OFFLINE_FIRST_QUERY_OPTIONS } from "@/lib/offline/offlineQuery";
import { fetchAllRows } from "@/lib/supabase/pagedRead";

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

/** Une ligne du journal : un aliment noté dans un repas. */
export type JournalEntry = Tables<"nutrition">;
type NutritionInsert = Omit<TablesInsert<"nutrition">, "user_id">;

const nutritionRepo = createOfflineRepository("nutrition");

export function useNutrition(date: string) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: ["nutrition", date],
    enabled: !!userId,
    staleTime: 30_000,
    queryFn: async (): Promise<JournalEntry[]> => {
      if (!userId) return [];
      await nutritionRepo.refresh(
        userId,
        () =>
          supabase
            .from("nutrition")
            .select("*")
            .eq("user_id", userId)
            .eq("date", date)
            .order("created_at", { ascending: true }),
        (row) => row.date === date,
      );
      const local = await nutritionRepo.list(userId);
      return local
        .filter((r) => r.date === date)
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
  });
}

/**
 * Le journal en détail sur une période : ce que le serveur connaît, et ce qui n'est pas encore parti. Il attend le serveur
 * avant de répondre (l'appareil ne connaît que les jours qu'il a ouverts) ; hors connexion, l'appareil fait foi.
 */
export function useNutritionPeriod(from: string, to: string, enabled = true) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  return useQuery({
    ...OFFLINE_FIRST_QUERY_OPTIONS,
    queryKey: ["nutrition", "period", from, to],
    enabled: enabled && !!userId,
    staleTime: 30_000,
    queryFn: async (): Promise<JournalEntry[]> => {
      if (!userId) return [];
      const read = () =>
        fetchAllRows<JournalEntry>(
          () =>
            supabase
              .from("nutrition")
              .select("*", { count: "exact" })
              .eq("user_id", userId)
              .gte("date", from)
              .lte("date", to)
              .order("id"),
          { label: "nutrition" },
        );
      await nutritionRepo.refresh(
        userId,
        async () => ({ data: await read(), error: null }),
        () => false,
      );
      const local = await nutritionRepo.list(userId);
      return local.filter((row) => row.date >= from && row.date <= to);
    },
  });
}

/**
 * Journal sur une plage de dates (inclusive) : TDEE observé (`lib/fitness/adaptiveTdee.ts`) et grille
 * des repas notés (`lib/nutrition/mealJournal.ts`). Lu au serveur, jamais dans le store local : celui-ci
 * ne contient que les jours déjà ouverts, et un sous-ensemble fausserait les deux. Huit semaines bien
 * notées dépassent le plafond d'une réponse : la lecture se fait page par page, complétude prouvée.
 */
export function useNutritionRange(startDate: string, endDate: string) {
  return useQuery({
    queryKey: ["nutrition", "range", startDate, endDate],
    staleTime: 60_000,
    queryFn: () =>
      fetchAllRows<Pick<JournalEntry, "date" | "meal" | "calories" | "proteins">>(
        () =>
          supabase
            .from("nutrition")
            .select("date, meal, calories, proteins", { count: "exact" })
            .gte("date", startDate)
            .lte("date", endDate)
            .order("id"),
        { label: "nutrition" },
      ),
  });
}

export function useAddNutrition() {
  return useUserMutation(
    async (userId, input: NutritionInsert) => {
      return nutritionRepo.create(userId, input);
    },
    {
      onSuccess: (_result, vars) => {
        logActivity("meal", `Repas ajouté : ${vars.name ?? "aliment"}`, { date: vars.date });
      },
      success: "Repas ajouté",
      invalidates: [["nutrition"], ["user_activity"], ["activity_streak"]],
    },
  );
}

/**
 * Ajoute plusieurs aliments d'un coup et renvoie les lignes créées (pour
 * permettre « Annuler »). `silent` : pas de toast de succès générique —
 * l'appelant affiche le sien.
 */
export function useAddNutritionBatch(options: { silent?: boolean } = {}) {
  const silent = options.silent ?? false;
  return useUserMutation(
    async (userId, inputs: NutritionInsert[]): Promise<JournalEntry[]> => {
      if (inputs.length === 0) return [];
      const created: JournalEntry[] = [];
      for (const input of inputs) {
        created.push(await nutritionRepo.create(userId, input));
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
        }
      },
      invalidates: [
        ["nutrition"],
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
      await nutritionRepo.update(id, userId, patch as Partial<JournalEntry>);
    },
    { invalidates: [["nutrition"]] },
  );
}

async function copyRows(userId: string, rows: JournalEntry[], date: string): Promise<number> {
  for (const r of rows) {
    const { id: _id, user_id: _uid, created_at: _ca, updated_at: _ua, ...rest } = r;
    await nutritionRepo.create(userId, { ...rest, date, entry_source: "copy" });
  }
  return rows.length;
}

export function useCopyNutritionDay() {
  return useUserMutation(
    async (userId, { from, to }: { from: string; to: string }) => {
      if (from === to) throw new Error("Choisis un autre jour à copier");
      const all = await nutritionRepo.list(userId);
      const rows = all.filter((r) => r.date === from);
      if (rows.length === 0) throw new Error("Aucun repas à copier ce jour-là");
      return copyRows(userId, rows, to);
    },
    {
      success: (n) => `${n} repas copiés`,
      invalidates: [["nutrition"]],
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
      invalidates: [["nutrition"]],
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
      return copyRows(userId, rows, to);
    },
    {
      success: (n) => `${n} aliment${n > 1 ? "s" : ""} copié${n > 1 ? "s" : ""}`,
      invalidates: [["nutrition"]],
    },
  );
}
