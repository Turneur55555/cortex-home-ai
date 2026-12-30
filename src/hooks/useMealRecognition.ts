import { useMemo } from "react";
import type { ProductLabel } from "../../supabase/functions/_shared/product-label.ts";
import { useNutritionHabitsHistory } from "@/hooks/useNutritionHabits";
import { callFunction } from "@/lib/callFunction";
import { photoToBase64 } from "@/lib/image";
import {
  buildKnownFoods,
  groundAiItems,
  knownFoodsPayload,
  type AiMealItem,
} from "@/lib/nutrition/aiMealGrounding";
import { isMealSlug, type MealSlug } from "@/lib/nutrition/meals";
import { seenFromAi, seenFromProduct, type SeenFood } from "@/lib/nutrition/viewfinder";
import { lookupBarcode } from "@/services/foodCatalog";

/** Réponse commune de `scan-meal` (photo) et `parse-meal-text` (voix, texte). */
interface MealAnswer {
  items?: AiMealItem[];
  meal?: string;
  confidence?: number;
  /** La photo montrait l'étiquette d'un produit. */
  label?: ProductLabel;
}

export interface Recognized {
  foods: SeenFood[];
  label: ProductLabel | null;
  meal: MealSlug | null;
  confidence: number | null;
}

/** Ce que voit, entend ou lit le viseur, en aliments prêts à noter. */
export function useMealRecognition() {
  // Aliments déjà dans le journal : l'IA réutilise leur nom, et leurs macros sont recalculées depuis LEURS
  // valeurs pour 100 g (voir aiMealGrounding.ts).
  const { data: history } = useNutritionHabitsHistory();
  const known = useMemo(() => buildKnownFoods(history ?? []), [history]);
  const knownBody = known.length > 0 ? { known_foods: knownFoodsPayload(known) } : {};

  const recognized = (answer: MealAnswer, source: "ai_photo" | "ai_voice"): Recognized => ({
    foods: answer.label ? [] : seenFromAi(groundAiItems(answer.items ?? [], known), source),
    label: answer.label ?? null,
    meal: isMealSlug(answer.meal ?? "") ? (answer.meal as MealSlug) : null,
    confidence: answer.confidence ?? null,
  });

  return {
    /** `hint` : ce que le joueur dit de son plat, prioritaire sur ce que l'IA croit voir. */
    readPhoto: async (photo: Blob, hint: string) => {
      const { b64, mime } = await photoToBase64(photo);
      if (b64.length < 100) throw new Error("Image vide ou illisible. Réessaie.");
      const answer = await callFunction<MealAnswer>(
        "scan-meal",
        {
          image_base64: b64,
          mime_type: mime,
          ...(hint && { user_context: hint }),
          ...knownBody,
        },
        "Pas de réponse. Vérifie ta connexion et réessaie.",
      );
      return recognized(answer, "ai_photo");
    },
    readText: async (text: string) =>
      recognized(
        await callFunction<MealAnswer>(
          "parse-meal-text",
          { text, ...knownBody },
          "Pas de réponse. Vérifie ta connexion et réessaie.",
        ),
        "ai_voice",
      ),
    /** `null` : personne ne connaît encore ce produit. */
    readCode: async (code: string): Promise<SeenFood | null> => {
      const product = await lookupBarcode(code).catch(() => {
        throw new Error("Pas de réponse. Vérifie ta connexion et réessaie.");
      });
      return product && seenFromProduct(product, code);
    },
  };
}
