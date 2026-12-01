import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface AnalysisNutrient {
  key: string;
  label: string;
  unit: string;
  rda: number;
  intake: number;
  intake_from_supplements: number;
  pct: number;
  status: "ok" | "low" | "deficient" | "unknown";
}

export interface NutritionAnalysisResult {
  ok: boolean;
  period_days: number;
  /** Aliments des journées complètes (les seuls qui comptent, INVARIANTS §6.1). */
  meals_analyzed: number;
  /**
   * Journées complètes (dîner saisi ou bouclée) de la période : l'apport moyen
   * est calculé sur elles seules. Absent d'une réponse d'avant le 01/12/2026.
   */
  complete_days?: number;
  /** Journées avec au moins un aliment saisi. */
  days_with_entries?: number;
  coverage: number;
  nutrients: AnalysisNutrient[];
  signals: AnalysisNutrient[];
  supplements_considered: Array<{ name: string; nutrient: string; daily: number; unit: string }>;
  /** Compléments actifs dont la dose n'est pas chiffrable (« 2 gélules ») : apport inconnu. */
  supplements_unquantified?: Array<{ name: string; nutrient: string }>;
  ai_summary: string | null;
  disclaimer: string;
  error?: string;
}

export function useNutritionAnalysis() {
  return useMutation({
    mutationFn: async (days: number): Promise<NutritionAnalysisResult> => {
      const { data, error } = await supabase.functions.invoke<NutritionAnalysisResult>(
        "nutrition-analysis",
        { body: { days } },
      );
      if (error) throw error;
      if (!data) throw new Error("Réponse vide");
      return data;
    },
  });
}
