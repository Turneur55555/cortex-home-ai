import { useState } from "react";
import { Pencil, Star, Trash2 } from "lucide-react";
import { WeightSelector } from "@/components/fitness/WeightSelector";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { capitalizeFood } from "@/lib/nutrition/foodFamilies";
import { foodMacros, type FridgeFood } from "@/lib/nutrition/fridge";
import { formatDecimal, parseDecimal } from "@/lib/nutrition/weight";
import { kcal } from "./FridgeShelves";

/** Combien de cet aliment, et ce qu'on peut en faire d'autre. */
export function QuantitySheet({
  food,
  inTray,
  isFavorite,
  onClose,
  onDone,
  onRemove,
  onFavorite,
  onEditValues,
}: {
  food: FridgeFood;
  inTray: boolean;
  isFavorite: boolean;
  onClose: () => void;
  onDone: (food: FridgeFood) => void;
  onRemove: () => void;
  onFavorite: (food: FridgeFood) => void;
  /** Absent pour une portion sans poids : ses valeurs ne sont pas pour 100 g. */
  onEditValues?: () => void;
}) {
  const [text, setText] = useState(() => formatDecimal(food.grams));
  const grams = parseDecimal(text);
  const valid = food.grams == null || (grams != null && grams > 0);
  const sized: FridgeFood = food.grams == null || !valid ? food : { ...food, grams };
  const macros = foodMacros(sized);
  const n = (value: number | null) => Math.round(value ?? 0);
  return (
    <DragSheet open title={capitalizeFood(food.label)} subtitle={food.name} onClose={onClose}>
      {food.grams != null && (
        <WeightSelector
          food={{ id: food.name, name: food.name, ...food.base }}
          value={text}
          onChange={setText}
        />
      )}
      <p className={`mt-3 ${SOFT_TEXT}`}>
        <b className="text-foreground">
          {kcal(macros.calories)}, {n(macros.proteins)} g de protéines
        </b>
        , {n(macros.carbs)} g de glucides, {n(macros.fats)} g de lipides
      </p>
      <button
        type="button"
        disabled={!valid}
        onClick={() => onDone(sized)}
        className={`${MAIN_BUTTON} mt-4 h-[52px] w-full text-[15px]`}
      >
        {inTray ? "C'est bon" : "Sortir du frigo"}
      </button>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onFavorite(sized)}
          className={`${SOFT_BUTTON} flex-1 gap-1.5 whitespace-nowrap`}
        >
          <Star aria-hidden className="h-4 w-4" fill={isFavorite ? "currentColor" : "none"} />
          {isFavorite ? "Retirer des favoris" : "Favori"}
        </button>
        {onEditValues && (
          <button
            type="button"
            onClick={onEditValues}
            className={`${SOFT_BUTTON} flex-1 gap-1.5 whitespace-nowrap`}
          >
            <Pencil aria-hidden className="h-4 w-4" />
            Ses valeurs
          </button>
        )}
        {inTray && (
          <button
            type="button"
            onClick={onRemove}
            className={`${SOFT_BUTTON} flex-1 gap-1.5 whitespace-nowrap text-destructive`}
          >
            <Trash2 aria-hidden className="h-4 w-4" />
            Enlever
          </button>
        )}
      </div>
    </DragSheet>
  );
}
