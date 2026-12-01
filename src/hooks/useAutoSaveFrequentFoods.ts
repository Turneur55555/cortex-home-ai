import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { customFoodsRepo } from "@/hooks/useCustomFoods";
import { getIsOnline } from "@/lib/offline/networkStatus";
import { fetchAllRows } from "@/lib/supabase/pagedRead";
import { NUTRITION_HISTORY_COLUMNS, type NutritionHistoryRow } from "@/lib/nutrition/habits";
import { autoSaveMemoryKey, foodsToAutoSave } from "@/lib/nutrition/autoSaveFoods";

/**
 * Enregistre dans « Mes aliments » tout aliment saisi au moins deux fois
 * (règle pure : `lib/nutrition/autoSaveFoods.ts`). Monté dans l'onglet
 * Nutrition ; se rejoue quand l'historique change (après un ajout).
 *
 * - Historique COMPLET du journal (pas seulement 90 jours), lu page par page
 *   avec complétude prouvée (INVARIANTS §4.1). Hors connexion : rien n'est
 *   fait, on réessaie à la prochaine ouverture.
 * - Écriture via le moteur offline (`customFoodsRepo`), sérialisée dans
 *   l'onglet : deux passes ne peuvent pas créer le même aliment.
 * - Un aliment déjà enregistré automatiquement sur cet appareil ne l'est plus
 *   jamais : si le joueur le supprime de « Mes aliments », il ne revient pas.
 */

export const NUTRITION_FULL_HISTORY_KEY = ["nutrition_full_history"] as const;

const MEMORY_PREFIX = "cortex.autoSavedFoods.v1:";

function readMemory(userId: string): Set<string> {
  try {
    const raw = localStorage.getItem(MEMORY_PREFIX + userId);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function writeMemory(userId: string, names: Set<string>): void {
  try {
    localStorage.setItem(MEMORY_PREFIX + userId, JSON.stringify([...names]));
  } catch {
    /* stockage indisponible : la déduplication par « Mes aliments » suffit */
  }
}

let running: Promise<number> | null = null;

/** Une passe : crée les aliments manquants, renvoie leur nombre. */
export async function autoSaveFrequentFoods(
  userId: string,
  history: ReadonlyArray<NutritionHistoryRow>,
  serverExisting: ReadonlyArray<{ name: string }> = [],
): Promise<number> {
  if (running) await running.catch(() => 0);
  const pass = (async () => {
    // Local (y compris les créations pas encore synchronisées) + serveur (créés
    // sur un autre appareil, jamais ouverts ici) : aucun doublon possible.
    const existing = [...(await customFoodsRepo.list(userId)), ...serverExisting];
    const memory = readMemory(userId);
    const drafts = foodsToAutoSave(history, existing, memory);
    let created = 0;
    for (const draft of drafts) {
      await customFoodsRepo.create(userId, {
        food_id: null,
        brand: null,
        name: draft.name,
        calories: draft.calories,
        proteins: draft.proteins,
        carbs: draft.carbs,
        fats: draft.fats,
        default_serving_grams: draft.default_serving_grams,
      });
      memory.add(autoSaveMemoryKey(draft.name));
      created++;
    }
    if (created > 0) writeMemory(userId, memory);
    return created;
  })();
  running = pass;
  try {
    return await pass;
  } finally {
    if (running === pass) running = null;
  }
}

export function useAutoSaveFrequentFoods(): void {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const qc = useQueryClient();

  const { data: history } = useQuery({
    queryKey: [...NUTRITION_FULL_HISTORY_KEY, userId],
    enabled: !!userId && getIsOnline(),
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<NutritionHistoryRow[]> => {
      if (!userId) return [];
      return fetchAllRows<NutritionHistoryRow>(
        () =>
          supabase
            .from("nutrition")
            .select(`id, ${NUTRITION_HISTORY_COLUMNS}`, { count: "exact" })
            .eq("user_id", userId)
            .order("date", { ascending: true })
            .order("id"),
        { label: "historique nutrition (Mes aliments)" },
      );
    },
  });

  useEffect(() => {
    if (!userId || !history || history.length === 0) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("food_custom_foods")
        .select("name")
        .eq("user_id", userId)
        .limit(2000);
      // Sans la liste serveur, on ne sait pas ce qui existe déjà : on s'abstient.
      if (error || !data) return 0;
      return autoSaveFrequentFoods(userId, history, data);
    })()
      .then((created) => {
        if (cancelled || created === 0) return;
        qc.invalidateQueries({ queryKey: ["custom_foods"] });
        toast.success(
          created === 1
            ? "1 aliment ajouté à Mes aliments"
            : `${created} aliments ajoutés à Mes aliments`,
          { description: "Tout aliment saisi au moins deux fois y est enregistré." },
        );
      })
      .catch(() => {
        /* réessayé à la prochaine ouverture */
      });
    return () => {
      cancelled = true;
    };
  }, [userId, history, qc]);
}
