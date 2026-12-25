import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useAddNutritionBatch } from "@/hooks/use-fitness";
import { useCreateSavedMeal } from "@/hooks/use-saved-meals";
import { useNutritionHabitsHistory } from "@/hooks/useNutritionHabits";
import {
  buildKnownFoods,
  defaultSavedMealName,
  groundAiItems,
  knownFoodsPayload,
  resolveAnalyzedMeal,
  savedMealItemsFromAi,
  type AiMealItem,
} from "@/lib/nutrition/aiMealGrounding";
import {
  clampMacroSet,
  detectMealFromHour,
  isMealSlug,
  type MealSlug,
} from "@/lib/nutrition/meals";
import { buildAiMealLogEntry } from "@/lib/nutrition/weight";

/** Réponse commune de `scan-meal` (photo) et `parse-meal-text` (voix, texte). */
export interface AiMealAnalysis {
  items: AiMealItem[];
  meal?: string;
  confidence?: number;
  details?: string;
}

/** Relecture d'un repas analysé par l'IA : aliments, créneau, puis enregistrement au journal. */
export function useAiMealReview({
  date,
  source,
  initialMeal,
  onSaved,
}: {
  date: string;
  source: "ai_photo" | "ai_voice";
  /** Créneau d'où le joueur est parti (ex. « Dîner ») : il prime sur tout le reste. */
  initialMeal?: MealSlug | null;
  onSaved: () => void;
}) {
  const [analysis, setAnalysis] = useState<AiMealAnalysis | null>(null);
  const [items, setItems] = useState<AiMealItem[]>([]);
  const [meal, setMeal] = useState<MealSlug>(() => initialMeal ?? detectMealFromHour());
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  // Un plat qu'on refait se rajoute ensuite depuis « Mes repas », sans nouvelle analyse.
  const [saveAsMeal, setSaveAsMeal] = useState(false);
  const [savedMealName, setSavedMealName] = useState("");
  const addBatch = useAddNutritionBatch();
  const createSavedMeal = useCreateSavedMeal();

  // Aliments déjà dans le journal : l'IA réutilise leur nom, et leurs macros
  // sont recalculés depuis LEURS valeurs /100 g (voir aiMealGrounding.ts).
  const { data: history } = useNutritionHabitsHistory();
  const knownFoods = useMemo(() => buildKnownFoods(history ?? []), [history]);

  /** Affiche une analyse à relire ; `found` (« détecté », « identifié ») complète l'annonce. */
  function show(result: AiMealAnalysis, found: string, trustAiGuess: boolean) {
    const grounded = groundAiItems(result.items ?? [], knownFoods);
    setAnalysis(result);
    setItems(grounded);
    setEditingIdx(null);
    setSaveAsMeal(false);
    setSavedMealName(defaultSavedMealName(grounded));
    setMeal(
      resolveAnalyzedMeal<MealSlug>({
        fromSlot: initialMeal,
        aiGuess: isMealSlug(result.meal ?? "") ? (result.meal as MealSlug) : null,
        byHour: detectMealFromHour(),
        trustAiGuess,
      }),
    );
    const plural = (n: number) => (n > 1 ? "s" : "");
    const n = grounded.length;
    const fromJournal = grounded.filter((i) => i.groundedOn).length;
    const confidence =
      source === "ai_photo" && result.confidence != null
        ? ` (${Math.round(result.confidence * 100)}%)`
        : "";
    toast.success(
      `${n} aliment${plural(n)} ${found}${plural(n)}${confidence}` +
        (fromJournal > 0 ? ` · ${fromJournal} reconnu${plural(fromJournal)} dans ton journal` : ""),
    );
  }

  function clear() {
    setAnalysis(null);
    setItems([]);
    setEditingIdx(null);
  }

  function save() {
    if (items.length === 0) return;
    addBatch.mutate(
      items.map((item) => ({
        date,
        meal,
        // Valeurs bornées aux contraintes de la base (l'IA peut halluciner). Le poids estimé devient
        // le poids de référence du journal, que WeightEditModal retrouve à la réouverture.
        ...buildAiMealLogEntry({ ...item, ...clampMacroSet(item) }),
        entry_source: source,
        food_id: item.foodId ?? null,
      })),
      {
        onSuccess: () => {
          if (saveAsMeal) {
            createSavedMeal.mutate({
              name: savedMealName.trim() || defaultSavedMealName(items),
              meal,
              items: savedMealItemsFromAi(items),
            });
          }
          onSaved();
        },
      },
    );
  }

  const isEditing = editingIdx != null;
  return {
    analysis,
    items,
    isEditing,
    isSaving: addBatch.isPending,
    /** Aliments du journal à joindre à la demande d'analyse. */
    knownFoodsBody: knownFoods.length > 0 ? { known_foods: knownFoodsPayload(knownFoods) } : {},
    show,
    clear,
    save,
    mealProps: { value: meal, onChange: setMeal, disabled: isEditing },
    itemsProps: { items, onItemsChange: setItems, editingIdx, onEditingIdxChange: setEditingIdx },
    saveAsMealProps: {
      checked: saveAsMeal,
      onCheckedChange: setSaveAsMeal,
      name: savedMealName,
      onNameChange: setSavedMealName,
      disabled: isEditing,
    },
  };
}
