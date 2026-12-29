import { useState } from "react";
import { BookmarkPlus, Copy, Pencil, Trash2 } from "lucide-react";
import { FoodSlot } from "@/components/fitness/meals/FoodItem";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON, SOFT_BUTTON } from "@/components/shared/noteStyles";
import {
  useCreateSavedMeal,
  useDeleteSavedMeal,
  useDuplicateSavedMeal,
} from "@/hooks/use-saved-meals";
import { capitalizeFood } from "@/lib/nutrition/foodFamilies";
import { foodMacros, fridgeEntry, type FridgeBox } from "@/lib/nutrition/fridge";
import { isProteinRich } from "@/lib/nutrition/mealFoods";
import type { MealSlug } from "@/lib/nutrition/meals";
import { kcal, weight } from "./FridgeShelves";

/** Ce qu'il y a dans une boîte, et de quoi la garder, la changer ou la jeter. */
export function BoxSheet({
  box,
  meal,
  inTray,
  onClose,
  onTake,
  onEdit,
}: {
  box: FridgeBox;
  meal: MealSlug;
  inTray: boolean;
  onClose: () => void;
  onTake: () => void;
  onEdit: (savedId: string) => void;
}) {
  const save = useCreateSavedMeal();
  const duplicate = useDuplicateSavedMeal();
  const remove = useDeleteSavedMeal();
  const [confirming, setConfirming] = useState(false);
  const { savedId } = box;
  const action = `${SOFT_BUTTON} flex-1 gap-1.5 whitespace-nowrap`;
  return (
    <>
      <DragSheet
        open
        title={box.name}
        subtitle={`${kcal(box.calories)}, ${box.proteins} g de protéines`}
        onClose={onClose}
      >
        <ul>
          {box.foods.map((food, i) => {
            const macros = foodMacros(food);
            return (
              <li
                key={i}
                className="flex min-h-[56px] items-center gap-3 border-t border-white/[0.09]"
              >
                <FoodSlot drawing={food.family} rich={isProteinRich(macros)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">
                    {capitalizeFood(food.label)}
                  </span>
                  <span className="block truncate text-[13px] text-[#a9a9b8]">
                    {food.grams != null ? weight(food.grams) : "1 portion"}
                  </span>
                </span>
                <span className="text-[13px] text-[#c3c3cf]">{kcal(macros.calories)}</span>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={onTake}
          className={`${MAIN_BUTTON} mt-3 h-[52px] w-full text-[15px]`}
        >
          {inTray ? "Ranger" : "Sortir du frigo"}
        </button>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {savedId ? (
            <>
              <button type="button" onClick={() => onEdit(savedId)} className={action}>
                <Pencil aria-hidden className="h-4 w-4" />
                Modifier
              </button>
              <button
                type="button"
                disabled={duplicate.isPending}
                onClick={() => duplicate.mutate(savedId, { onSuccess: onClose })}
                className={action}
              >
                <Copy aria-hidden className="h-4 w-4" />
                Dupliquer
              </button>
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className={`${action} text-destructive`}
              >
                <Trash2 aria-hidden className="h-4 w-4" />
                Supprimer
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={save.isPending}
              onClick={() =>
                save.mutate(
                  {
                    name: capitalizeFood(
                      [...new Set(box.foods.map((food) => food.label))].join(", "),
                    ),
                    meal,
                    items: box.foods.map(fridgeEntry),
                  },
                  { onSuccess: onClose },
                )
              }
              className={action}
            >
              <BookmarkPlus aria-hidden className="h-4 w-4" />
              Garder dans mes repas enregistrés
            </button>
          )}
        </div>
      </DragSheet>
      {confirming && savedId && (
        <ConfirmDialog
          title={`Supprimer « ${box.name} » ?`}
          message="Le repas enregistré disparaît. Ton journal ne change pas."
          confirmLabel="Supprimer"
          pending={remove.isPending}
          onCancel={() => setConfirming(false)}
          onConfirm={() => remove.mutate(savedId, { onSuccess: onClose })}
        />
      )}
    </>
  );
}
