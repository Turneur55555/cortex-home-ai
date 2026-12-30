import { ChevronDown, Minus, Plus } from "lucide-react";
import { MealSelect } from "@/components/fitness/MealSelect";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import type { RecipeWithMacros } from "@/hooks/useRecipes";
import { MEAL_LABELS, type MealSlug } from "@/lib/nutrition/meals";
import { recipeEntry, recipeTitle } from "@/lib/nutrition/notebook";
import { cn } from "@/lib/utils";

const STEP = 0.25;
const MAX_PARTS = 20;
const ROUND =
  "flex h-14 w-14 items-center justify-center rounded-full bg-white/[0.09] active:scale-95 disabled:opacity-40";

/** Combien de parts, et à quel repas. */
export function LogRecipeSheet({
  open,
  recipe,
  parts,
  meal,
  action,
  busy,
  onParts,
  onMeal,
  onLog,
  onClose,
}: {
  open: boolean;
  recipe: RecipeWithMacros;
  parts: number;
  meal: MealSlug;
  /** « Noter au dîner ». */
  action: string;
  busy: boolean;
  onParts: (parts: number) => void;
  onMeal: (meal: MealSlug) => void;
  onLog: () => void;
  onClose: () => void;
}) {
  const { calories, proteins } = recipeEntry(recipe, parts);
  return (
    <DragSheet
      open={open}
      title="Combien de parts ?"
      subtitle={recipeTitle(recipe.name)}
      onClose={onClose}
    >
      <div className="flex items-center justify-between gap-3 py-2">
        <button
          type="button"
          aria-label="Un quart de part en moins"
          disabled={parts <= STEP}
          onClick={() => onParts(parts - STEP)}
          className={ROUND}
        >
          <Minus aria-hidden className="h-6 w-6" />
        </button>
        <p aria-live="polite" className="text-center">
          <span className="block font-card text-[52px] font-extrabold leading-none">
            {parts.toLocaleString("fr-FR")}
          </span>
          <span className={SOFT_TEXT}>
            {calories.toLocaleString("fr-FR")} kcal, {Math.round(proteins)} g de protéines
          </span>
        </p>
        <button
          type="button"
          aria-label="Un quart de part en plus"
          disabled={parts >= MAX_PARTS}
          onClick={() => onParts(parts + STEP)}
          className={ROUND}
        >
          <Plus aria-hidden className="h-6 w-6" />
        </button>
      </div>
      <div className="relative mt-3 flex h-12 items-center justify-between rounded-2xl bg-white/[0.07] px-4 text-[15px] font-semibold">
        {MEAL_LABELS[meal]}
        <ChevronDown aria-hidden className="h-4 w-4 text-[#a9a9b8]" />
        <MealSelect
          value={meal}
          onChange={onMeal}
          label={null}
          ariaLabel="Repas"
          className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
        />
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onLog}
        className={cn(MAIN_BUTTON, "mt-4 h-[56px] w-full text-[16px]")}
      >
        {action}
      </button>
    </DragSheet>
  );
}
