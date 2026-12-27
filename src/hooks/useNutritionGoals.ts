import { useLastKnown } from "@/hooks/useLastKnown";
import { useUserMutation } from "@/hooks/useUserMutation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { localDateYMD } from "@/lib/dates";
import { writeLastKnown } from "@/lib/lastKnown";
import type { CalorieChange } from "@/lib/fitness/goalCap";
import type { Tables } from "@/integrations/supabase/types";
import {
  isCalorieStrategyGoal,
  isTargetRate,
  type CalorieStrategyGoal,
  type CalorieStrategyMode,
  type TargetRate,
} from "@/lib/fitness/calorieStrategy";

export type NutritionGoals = {
  calories: number | null;
  proteins: number | null;
  carbs: number | null;
  fats: number | null;
};

const rounded = (value: number | null | undefined) =>
  value != null ? Math.round(value) : undefined;

/**
 * Objectifs nutritionnels actifs + préférence de stratégie calorique
 * (Phase 4B — `nutrition_goals.goal/target_rate/calorie_strategy_mode/
 * last_auto_adjustment_at`, migration 20260807090000). `goal`/`targetRate`
 * décrivent une catégorie métier stable (jamais un coefficient) — même
 * principe que `metabolic_profile.activity_level`.
 */
interface NutritionGoalsWithStrategy extends NutritionGoals {
  goal: CalorieStrategyGoal | null;
  targetRate: TargetRate | null;
  /** `manual` par défaut — jamais activé automatiquement hors action explicite de l'utilisateur. */
  calorieStrategyMode: CalorieStrategyMode;
  /** Horodatage du dernier ajustement AUTOMATIQUE uniquement (jamais un `manual_apply`) — base du cooldown. */
  lastAutoAdjustmentAt: string | null;
  /**
   * Préférence macros — Phase 5B, migration 20260808090000. INDÉPENDANTE de
   * `calorieStrategyMode` (§2 du brief Phase 5B) : les quatre combinaisons
   * calories/macros manuel/automatique sont toutes valides. `manual` par
   * défaut, jamais activé automatiquement.
   */
  macroStrategyMode: CalorieStrategyMode;
  /** Un verrou actif fige la macro correspondante à sa valeur ACTIVE ci-dessus (`proteins`/`carbs`/`fats`) — voir `lib/fitness/macroStrategy.ts`. */
  proteinLocked: boolean;
  carbsLocked: boolean;
  fatLocked: boolean;
}

export function useNutritionGoals() {
  return useQuery({
    ...useLastKnown<NutritionGoalsWithStrategy | null>("nutrition_goals"),
    queryKey: ["nutrition_goals"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<NutritionGoalsWithStrategy | null> => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      const { data, error } = await supabase
        .from("nutrition_goals")
        .select(
          "calories, proteins, carbs, fats, goal, target_rate, calorie_strategy_mode, last_auto_adjustment_at, macro_strategy_mode, protein_locked, carbs_locked, fat_locked",
        )
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const goals: NutritionGoalsWithStrategy = {
        calories: data.calories,
        proteins: data.proteins,
        carbs: data.carbs,
        fats: data.fats,
        goal: isCalorieStrategyGoal(data.goal) ? data.goal : null,
        targetRate: isTargetRate(data.target_rate) ? data.target_rate : null,
        calorieStrategyMode: data.calorie_strategy_mode === "automatic" ? "automatic" : "manual",
        lastAutoAdjustmentAt: data.last_auto_adjustment_at,
        macroStrategyMode: data.macro_strategy_mode === "automatic" ? "automatic" : "manual",
        proteinLocked: data.protein_locked === true,
        carbsLocked: data.carbs_locked === true,
        fatLocked: data.fat_locked === true,
      };
      writeLastKnown(user.id, "nutrition_goals", goals);
      return goals;
    },
  });
}

/**
 * Édition MANUELLE des calories/macros (GoalsSheet) — ne touche jamais goal/target_rate/calorie_strategy_mode.
 * Un changement de calories passe par la RPC qui le DATE dans `calorie_goal_adjustments` : « Ton cap »
 * compte chaque jour avec l'objectif de ce jour-là (`lib/fitness/goalCap.ts`).
 */
export function useUpsertNutritionGoals() {
  const qc = useQueryClient();
  return useUserMutation(
    async (userId, input: NutritionGoals) => {
      const known = qc.getQueryData<NutritionGoals | null>(["nutrition_goals"]);
      if (input.calories && input.calories !== known?.calories) {
        const { error } = await supabase.rpc("apply_calorie_goal_adjustment", {
          _mode: "manual_apply",
          _applied_calories: input.calories,
          _reason: "Saisi à la main.",
        });
        if (error) throw error;
      }
      const { error } = await supabase
        .from("nutrition_goals")
        .upsert({ user_id: userId, ...input }, { onConflict: "user_id" });
      if (error) throw error;
    },
    {
      success: "Objectifs enregistrés",
      invalidates: [["nutrition_goals"], ["calorie_goal_adjustments"]],
    },
  );
}

/**
 * Bascule manual/automatic (+ objectif/rythme choisis) — sauvegarde
 * uniquement la PRÉFÉRENCE, n'applique aucune calorie (§34 : sauvegarder le
 * mode d'abord, évaluer/appliquer ensuite comme une étape séparée).
 */
export function useUpdateCalorieStrategyPreference() {
  return useUserMutation(
    async (
      userId,
      input: {
        mode: CalorieStrategyMode;
        goal?: CalorieStrategyGoal | null;
        targetRate?: TargetRate | null;
      },
    ) => {
      const { error } = await supabase.from("nutrition_goals").upsert(
        {
          user_id: userId,
          calorie_strategy_mode: input.mode,
          ...(input.goal !== undefined ? { goal: input.goal } : {}),
          ...(input.targetRate !== undefined ? { target_rate: input.targetRate } : {}),
        },
        { onConflict: "user_id" },
      );
      if (error) throw error;
    },
    { invalidates: [["nutrition_goals"]] },
  );
}

/**
 * Applique une calorie cible (manuelle validée ou automatique) via la RPC
 * transactionnelle `apply_calorie_goal_adjustment` — met à jour
 * `nutrition_goals.calories` ET insère l'historique en une seule opération
 * (jamais directement via un upsert client, voir migration 20260807090000).
 *
 * Les champs `macro*` (Phase 5B, migration 20260808090000) sont
 * OPTIONNELS : à ne fournir QUE lorsque Calories automatique ET Macros
 * automatique se déclenchent ensemble dans le même geste (§22 du brief
 * Phase 5B) — la RPC met alors AUSSI à jour proteins/carbs/fats et
 * journalise `macro_goal_adjustments` dans la MÊME transaction, évitant
 * l'état durable "calories mises à jour, macros encore alignées sur
 * l'ancien objectif". Pour un ajustement macros SEUL (manuel ou
 * automatique sans changement de calories), utiliser `useApplyMacroGoal`
 * ci-dessous à la place.
 */
export function useApplyCalorieGoal() {
  const qc = useQueryClient();
  return useUserMutation(
    async (
      _userId,
      input: {
        mode: "manual_apply" | "automatic";
        appliedCalories: number;
        recommendedCalories?: number | null;
        goal?: CalorieStrategyGoal | null;
        targetRate?: TargetRate | null;
        referenceTdeeKcal?: number | null;
        referenceSource?: "adaptive" | "modeled" | null;
        reason?: string | null;
        macroMode?: "manual_apply" | "automatic" | null;
        appliedProteins?: number | null;
        appliedCarbs?: number | null;
        appliedFats?: number | null;
        recommendedProteins?: number | null;
        recommendedCarbs?: number | null;
        recommendedFats?: number | null;
        proteinLocked?: boolean | null;
        carbsLocked?: boolean | null;
        fatLocked?: boolean | null;
        /** Phase 7 — raison de l'ajustement MACROS combiné (ex. `"lean_mass"`), voir migration 20260813090000. N'affecte jamais `calorie_goal_adjustments.reason` (paramètre `reason` ci-dessus, inchangé). */
        macroReason?: string | null;
      },
    ) => {
      const { error } = await supabase.rpc("apply_calorie_goal_adjustment", {
        _mode: input.mode,
        _applied_calories: Math.round(input.appliedCalories),
        _recommended_calories: rounded(input.recommendedCalories),
        _goal: input.goal ?? undefined,
        _target_rate: input.targetRate ?? undefined,
        _reference_tdee_kcal: rounded(input.referenceTdeeKcal),
        _reference_source: input.referenceSource ?? undefined,
        _reason: input.reason ?? undefined,
        _macro_mode: input.macroMode ?? undefined,
        _applied_proteins: rounded(input.appliedProteins),
        _applied_carbs: rounded(input.appliedCarbs),
        _applied_fats: rounded(input.appliedFats),
        _recommended_proteins: rounded(input.recommendedProteins),
        _recommended_carbs: rounded(input.recommendedCarbs),
        _recommended_fats: rounded(input.recommendedFats),
        _protein_locked: input.proteinLocked ?? undefined,
        _carbs_locked: input.carbsLocked ?? undefined,
        _fat_locked: input.fatLocked ?? undefined,
        _macro_reason: input.macroReason ?? undefined,
      });
      if (error) throw error;
    },
    {
      onSuccess: (_result, vars) => {
        if (vars.mode === "manual_apply") {
          toast.success("Objectif calorique mis à jour");
        }

        if (vars.appliedProteins != null) {
          qc.invalidateQueries({ queryKey: ["macro_goal_adjustments"] });
        }
      },
      invalidates: [["nutrition_goals"], ["calorie_goal_adjustments"]],
    },
  );
}

/**
 * Bascule manual/automatic + verrous individuels (Phase 5B) — sauvegarde
 * uniquement la PRÉFÉRENCE (même principe que
 * `useUpdateCalorieStrategyPreference`, indépendant de celle-ci). Un
 * verrou active fige la macro sur sa valeur ACTIVE courante — cette
 * mutation ne duplique jamais cette valeur, elle bascule seulement le
 * booléen (voir `lib/fitness/macroStrategy.ts` + migration 20260808090000).
 */
export function useUpdateMacroStrategyPreference() {
  return useUserMutation(
    async (
      userId,
      input: {
        mode?: CalorieStrategyMode;
        proteinLocked?: boolean;
        carbsLocked?: boolean;
        fatLocked?: boolean;
      },
    ) => {
      const { error } = await supabase.from("nutrition_goals").upsert(
        {
          user_id: userId,
          ...(input.mode !== undefined ? { macro_strategy_mode: input.mode } : {}),
          ...(input.proteinLocked !== undefined ? { protein_locked: input.proteinLocked } : {}),
          ...(input.carbsLocked !== undefined ? { carbs_locked: input.carbsLocked } : {}),
          ...(input.fatLocked !== undefined ? { fat_locked: input.fatLocked } : {}),
        },
        { onConflict: "user_id" },
      );
      if (error) throw error;
    },
    { invalidates: [["nutrition_goals"]] },
  );
}

/**
 * Applique des macros (manuelle validée ou automatique) via la RPC
 * transactionnelle `apply_macro_goal_adjustment` — met à jour
 * `nutrition_goals.proteins/carbs/fats` ET insère l'historique en une seule
 * opération. Ne touche JAMAIS `calories` (voir migration 20260808090000).
 * Pour le cas où Calories automatique ET Macros automatique se déclenchent
 * ensemble, voir `useApplyCalorieGoal` (chemin atomique combiné) à la
 * place de cette mutation.
 */
export function useApplyMacroGoal() {
  return useUserMutation(
    async (
      _userId,
      input: {
        mode: "manual_apply" | "automatic";
        appliedProteins: number;
        appliedCarbs: number;
        appliedFats: number;
        recommendedProteins?: number | null;
        recommendedCarbs?: number | null;
        recommendedFats?: number | null;
        calorieTarget?: number | null;
        goal?: CalorieStrategyGoal | null;
        proteinLocked?: boolean | null;
        carbsLocked?: boolean | null;
        fatLocked?: boolean | null;
        /** Phase 7 — raison de l'ajustement (ex. `"lean_mass"` quand une composition corporelle exploitable a influencé la cible protéique), voir migration 20260813090000. */
        reason?: string | null;
      },
    ) => {
      const { error } = await supabase.rpc("apply_macro_goal_adjustment", {
        _mode: input.mode,
        _applied_proteins: Math.round(input.appliedProteins),
        _applied_carbs: Math.round(input.appliedCarbs),
        _applied_fats: Math.round(input.appliedFats),
        _recommended_proteins: rounded(input.recommendedProteins),
        _recommended_carbs: rounded(input.recommendedCarbs),
        _recommended_fats: rounded(input.recommendedFats),
        _calorie_target: rounded(input.calorieTarget),
        _goal: input.goal ?? undefined,
        _protein_locked: input.proteinLocked ?? undefined,
        _carbs_locked: input.carbsLocked ?? undefined,
        _fat_locked: input.fatLocked ?? undefined,
        _reason: input.reason ?? undefined,
      });
      if (error) throw error;
    },
    {
      onSuccess: (_result, vars) => {
        if (vars.mode === "manual_apply") {
          toast.success("Macros mises à jour");
        }
      },
      invalidates: [["nutrition_goals"], ["macro_goal_adjustments"]],
    },
  );
}

/** Dernier ajustement appliqué, manuel ou automatique — encart « Dernier ajustement ». */
export function useLastAdjustment<T extends "calorie_goal_adjustments" | "macro_goal_adjustments">(
  table: T,
) {
  return useQuery({
    queryKey: [table],
    staleTime: 60_000,
    queryFn: async (): Promise<Tables<T> | null> => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      const { data, error } = await supabase
        .from(table as "macro_goal_adjustments")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as Tables<T> | null;
    },
  });
}

/** Plafond de lecture (invariant 4.1) : bien plus de changements qu'un objectif n'en verra. */
const CHANGES_READ_LIMIT = 200;

/** Les changements de calories visées, du plus ancien au plus récent, datés au jour local. */
export function useCalorieChanges() {
  const userId = useAuth().user?.id ?? null;
  return useQuery({
    ...useLastKnown<CalorieChange[]>("calorie_changes"),
    queryKey: ["calorie_goal_adjustments", "changes", userId],
    enabled: !!userId,
    queryFn: async (): Promise<CalorieChange[]> => {
      const { data, error } = await supabase
        .from("calorie_goal_adjustments")
        .select("created_at, previous_calories, applied_calories")
        .eq("user_id", userId!)
        .order("created_at", { ascending: false })
        .limit(CHANGES_READ_LIMIT);
      if (error) throw error;
      const changes = data.reverse().map((row) => ({
        date: localDateYMD(new Date(row.created_at)),
        fromKcal: row.previous_calories,
        toKcal: row.applied_calories,
      }));
      writeLastKnown(userId!, "calorie_changes", changes);
      return changes;
    },
  });
}
