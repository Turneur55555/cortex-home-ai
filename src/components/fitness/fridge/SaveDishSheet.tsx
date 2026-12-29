import { useState, type FormEvent } from "react";
import { FoodItem } from "@/components/fitness/meals/FoodItem";
import { DragSheet } from "@/components/shared/DragSheet";
import { Field, SubmitButton } from "@/components/shared/FormComponents";
import { useCreateSavedMeal, useUpdateSavedMeal } from "@/hooks/use-saved-meals";
import { dishName, foodsTotal, fridgeEntry, type FridgeFood } from "@/lib/nutrition/fridge";
import { MEAL_OPTIONS, type MealSlug } from "@/lib/nutrition/meals";
import { cn } from "@/lib/utils";
import { kcal } from "./FridgeShelves";

/** Dernière étape d'un repas composé : son nom, et le moment où il se mange. */
export function SaveDishSheet({
  savedId,
  initialName,
  initialMeal,
  foods,
  onClose,
  onSaved,
}: {
  /** `null` : un nouveau repas. */
  savedId: string | null;
  initialName: string | null;
  initialMeal: MealSlug;
  foods: readonly FridgeFood[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const create = useCreateSavedMeal();
  const update = useUpdateSavedMeal();
  const [name, setName] = useState(() => initialName ?? dishName(foods));
  const [meal, setMeal] = useState(initialMeal);
  const total = foodsTotal(foods);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const dish = { name: name.trim() || dishName(foods), meal, items: foods.map(fridgeEntry) };
    if (savedId) update.mutate({ id: savedId, ...dish }, { onSuccess: onSaved });
    else create.mutate(dish, { onSuccess: onSaved });
  };

  return (
    <DragSheet
      open
      title={savedId ? "Refermer la boîte" : "Nouvelle boîte"}
      subtitle={`${kcal(total.calories)}, ${Math.round(total.proteins)} g de protéines`}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        <div aria-hidden className="flex flex-wrap gap-1.5">
          {foods.map((food, i) => (
            <FoodItem key={i} drawing={food.family} size={38} />
          ))}
        </div>
        <Field label="Son nom" value={name} onChange={setName} />
        <fieldset>
          <legend className="mb-1.5 text-[13px] text-[#c3c3cf]">Pour quel moment</legend>
          <div className="flex flex-wrap gap-2">
            {MEAL_OPTIONS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={meal === value}
                onClick={() => setMeal(value)}
                className={cn(
                  "h-11 rounded-2xl px-3.5 text-[13.5px] font-semibold active:scale-95",
                  meal === value ? "bg-primary-bright text-[#191204]" : "bg-white/[0.09]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <SubmitButton pending={create.isPending || update.isPending}>Enregistrer</SubmitButton>
      </form>
    </DragSheet>
  );
}
