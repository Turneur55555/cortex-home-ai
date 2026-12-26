import { useState, type ReactNode } from "react";
import { BookmarkPlus, Copy, Loader2, Plus, Scale, Trash2 } from "lucide-react";
import {
  MAIN_BUTTON,
  RAISED_SURFACE,
  SOFT_BUTTON,
  SOFT_TEXT,
} from "@/components/shared/noteStyles";
import type { JournalEntry } from "@/hooks/useNutritionData";
import { capitalizeFood, recognizeFood } from "@/lib/nutrition/foodFamilies";
import { plainFoodName } from "@/lib/nutrition/habits";
import { isProteinRich, mealTotals } from "@/lib/nutrition/mealFoods";
import { MEAL_OPTIONS, type MealSlug } from "@/lib/nutrition/meals";
import { getWeightBadge } from "@/lib/nutrition/utils";
import type { ShownFood } from "./dayMeal";
import { FoodSlot } from "./FoodItem";
import { MenuItem, RowMenu } from "./RowMenu";
import { SwipeableNutritionItem } from "./SwipeableNutritionItem";

/** Ce qu'on peut faire d'un aliment noté. */
export interface FoodActions {
  busy: boolean;
  onEdit: (entry: JournalEntry) => void;
  onRepeat: (entry: JournalEntry) => void;
  onMove: (entry: JournalEntry, target: MealSlug) => void;
  onDelete: (entry: JournalEntry) => void;
}

/** Ce qu'on peut faire du repas entier. */
export interface MealActions {
  /** Absent pour un repas hors des cinq créneaux : rien ne permet d'y ajouter. */
  onAddFood?: () => void;
  onCopyYesterday: () => void;
  onDelete: () => void;
  saving: boolean;
  onSave: (name: string, done: () => void) => void;
}

/** Le repas noté, ouvert : une case et un nom par aliment, le plus protéiné en tête. */
export function LoggedMeal({
  label,
  entries,
  foodActions,
  mealActions,
}: {
  label: string;
  entries: JournalEntry[];
  foodActions: FoodActions;
  mealActions: MealActions;
}) {
  // Nom du modèle en cours de saisie ; `null` tant qu'on n'enregistre rien.
  const [modelName, setModelName] = useState<string | null>(null);
  const { carbs, fats } = mealTotals(entries);
  return (
    <div className="pb-3 pt-0.5">
      <ul className="flex flex-col gap-1.5">
        {entries.map((entry) => (
          <SwipeableNutritionItem
            key={entry.id}
            onDelete={() => foodActions.onDelete(entry)}
            onTap={() => foodActions.onEdit(entry)}
          >
            <div className="flex items-center">
              <button type="button" className="min-w-0 flex-1 py-1.5 pl-2 text-left">
                <FoodLine food={entry} />
              </button>
              <RowMenu
                label={`Actions : ${entry.name}`}
                disabled={foodActions.busy}
                className="h-[58px] w-10 text-[#a9a9b8]"
              >
                <MenuItem icon={Scale} onClick={() => foodActions.onEdit(entry)}>
                  Modifier la quantité
                </MenuItem>
                <MenuItem icon={Plus} onClick={() => foodActions.onRepeat(entry)}>
                  Ajouter encore une fois
                </MenuItem>
                <p className="px-3 py-2 text-[13px] text-[#a9a9b8]">Déplacer vers</p>
                <div className="grid grid-cols-2 gap-1.5 px-1.5 pb-1.5">
                  {MEAL_OPTIONS.filter((option) => option.value !== entry.meal).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="menuitem"
                      onClick={() => foodActions.onMove(entry, option.value)}
                      className="h-11 rounded-lg bg-white/[0.07] text-[13px] font-semibold active:bg-white/[0.14]"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <MenuItem icon={Trash2} destructive onClick={() => foodActions.onDelete(entry)}>
                  Supprimer
                </MenuItem>
              </RowMenu>
            </div>
          </SwipeableNutritionItem>
        ))}
      </ul>
      <p className={`px-2 pb-2.5 pt-2 ${SOFT_TEXT}`}>
        {Math.round(carbs)} g de glucides, {Math.round(fats)} g de lipides
      </p>

      {modelName !== null ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            mealActions.onSave(modelName.trim() || label, () => setModelName(null));
          }}
        >
          <input
            type="text"
            autoFocus
            aria-label="Nom du repas"
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            placeholder="Nom du repas"
            className="h-11 min-w-0 flex-1 rounded-2xl bg-white/[0.07] px-4 text-sm outline-none focus:ring-1 focus:ring-primary-bright"
          />
          <button
            type="submit"
            disabled={mealActions.saving}
            className={`${MAIN_BUTTON} shrink-0 gap-1.5`}
          >
            {mealActions.saving && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            Enregistrer
          </button>
        </form>
      ) : (
        <div className="flex gap-2">
          {mealActions.onAddFood && (
            <button
              type="button"
              onClick={mealActions.onAddFood}
              className={`${SOFT_BUTTON} flex-1 gap-1.5`}
            >
              <Plus aria-hidden className="h-4 w-4" />
              Ajouter un aliment
            </button>
          )}
          <RowMenu
            label={`Actions du repas : ${label}`}
            className="ml-auto h-11 w-11 rounded-2xl bg-white/[0.09]"
          >
            <MenuItem icon={Copy} onClick={mealActions.onCopyYesterday}>
              Copier celui d'hier
            </MenuItem>
            <MenuItem icon={BookmarkPlus} onClick={() => setModelName(label)}>
              Enregistrer comme modèle
            </MenuItem>
            <MenuItem icon={Trash2} destructive onClick={mealActions.onDelete}>
              Supprimer le repas
            </MenuItem>
          </RowMenu>
        </div>
      )}
    </div>
  );
}

/** Le repas pas encore noté, ouvert : ce que le « + » ajoutera, et les autres façons de le noter. */
export function OfferedMeal({ foods, children }: { foods: ShownFood[]; children: ReactNode }) {
  return (
    <div className="pb-3 pt-0.5">
      {foods.length > 0 && (
        <>
          <p className={`px-2 pb-2 ${SOFT_TEXT}`}>D'habitude, tu prends :</p>
          <ul className="mb-2.5 flex flex-col gap-1.5">
            {foods.map((food, i) => (
              <li key={i} className={`${RAISED_SURFACE} rounded-[18px] py-1.5 pl-2 pr-3`}>
                <FoodLine food={food} faded />
              </li>
            ))}
          </ul>
        </>
      )}
      {children}
    </div>
  );
}

function FoodLine({ food, faded = false }: { food: ShownFood; faded?: boolean }) {
  const { family, label } = recognizeFood(food.name);
  // « Kiwi » puis « Kiwi » n'apprend rien : le nom du journal ne s'écrit que s'il en dit plus.
  const fullName = plainFoodName(food.name) === plainFoodName(label) ? null : food.name;
  const detail = [getWeightBadge(food), fullName].filter(Boolean).join(" · ");
  return (
    <span className="flex min-h-[46px] items-center gap-2.5">
      <FoodSlot drawing={family} rich={isProteinRich(food)} faded={faded} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-5">
          {capitalizeFood(label)}
        </span>
        {detail && (
          <span className="block truncate text-[13px] leading-[17px] text-[#a9a9b8]">{detail}</span>
        )}
      </span>
      <span className="shrink-0 text-right">
        <span className="flex items-baseline justify-end gap-[3px] font-card text-xl font-bold leading-5">
          {Math.round(food.calories ?? 0)}
          <span className="font-sans text-[11px] font-normal text-[#a9a9b8]">kcal</span>
        </span>
        <span className="block text-[13px] font-semibold leading-[17px] text-primary-bright">
          {Math.round(food.proteins ?? 0)} g
        </span>
      </span>
    </span>
  );
}
