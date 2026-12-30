import { Loader2 } from "lucide-react";
import { FoodItem } from "@/components/fitness/meals/FoodItem";
import { kcal, weight } from "@/components/fitness/fridge/FridgeShelves";
import { MAIN_BUTTON } from "@/components/shared/noteStyles";
import { capitalizeFood } from "@/lib/nutrition/foodFamilies";
import { foodMacros, foodsTotal, trayVerdict, type FridgeFood } from "@/lib/nutrition/fridge";
import { cn } from "@/lib/utils";

/** Un repas prêt à noter : chaque poids se touche pour le changer, un seul bouton pour tout écrire. */
export function MealTray<Food extends FridgeFood>({
  foods,
  keyOf,
  left,
  action,
  actionLabel,
  pending,
  onEdit,
  onNote,
}: {
  foods: readonly Food[];
  keyOf: (food: Food) => string;
  /** Ce qu'il reste à manger ce jour-là. */
  left: { calories: number | null; proteins: number | null };
  /** « Noter », ou « Enregistrer » un repas qu'on compose. */
  action: string;
  actionLabel: string;
  pending: boolean;
  onEdit: (food: Food) => void;
  onNote: () => void;
}) {
  const total = foodsTotal(foods);
  const { kind, amount } = trayVerdict(total, left);
  return (
    <>
      <ul className="flex gap-[7px] overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {foods.map((food) => {
          const amountText =
            food.grams != null ? weight(food.grams) : kcal(foodMacros(food).calories);
          return (
            <li key={keyOf(food)} className="min-w-[82px] flex-1 shrink-0">
              <button
                type="button"
                onClick={() => onEdit(food)}
                aria-label={`Quantité : ${capitalizeFood(food.label)}, ${amountText}`}
                className="flex h-11 w-full items-center justify-center gap-[5px] whitespace-nowrap rounded-[14px] bg-white/[0.09] px-2.5 text-[13px] font-semibold active:scale-95"
              >
                <FoodItem drawing={food.family} size={26} />
                {amountText}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex items-center justify-between gap-3 px-5">
        <div className="min-w-0" aria-live="polite">
          <p className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="gold-text font-card text-[44px] font-extrabold leading-[40px]">
              {Math.round(total.proteins)}
            </span>
            <span className="text-sm font-semibold">g de protéines</span>
          </p>
          <p className="whitespace-nowrap text-[13px] leading-[17px] text-[#c3c3cf]">
            {kcal(total.calories)}
            {kind === "reached" && (
              <>
                , <b className="font-semibold text-foreground">objectif atteint</b>
              </>
            )}
            {kind === "missing" && `, il manquera ${amount} g`}
            {kind === "over" && (
              <>
                , <b className="font-semibold text-destructive">{amount} de trop</b>
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={onNote}
          aria-label={actionLabel}
          className={cn(MAIN_BUTTON, "h-[54px] shrink-0 gap-2 rounded-[19px] px-5 text-[15px]")}
        >
          {pending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          {action}
        </button>
      </div>
    </>
  );
}
