import type { ReactNode } from "react";
import { DragSheet } from "@/components/shared/DragSheet";
import type { DinnerIdea } from "@/lib/nutrition/dinnerIdeas";
import { mealFoods } from "@/lib/nutrition/mealFoods";
import { FoodItem } from "./FoodItem";
import { RoundButton } from "./MealsCard";

const kcal = (value: number) => Math.round(value).toLocaleString("fr-FR");
const COUNTS = ["", "Un", "Deux", "Trois"];

/** Le dîner pas encore noté : trois dîners déjà mangés qui rentrent, un toucher chacun. */
export function DinnerIdeasSheet({
  open,
  ideas,
  eaten,
  remainingCalories,
  pending,
  onAdd,
  onClose,
  children,
}: {
  open: boolean;
  ideas: DinnerIdea[];
  eaten: { calories: number; proteins: number };
  /** `null` sans objectif : on ne promet pas que « ça rentre ». */
  remainingCalories: number | null;
  pending: boolean;
  onAdd: (idea: DinnerIdea) => void;
  onClose: () => void;
  /** Les autres façons de noter le dîner. */
  children: ReactNode;
}) {
  const fits =
    remainingCalories != null &&
    ` qui rentre${ideas.length > 1 ? "nt" : ""} dans ${kcal(remainingCalories)} kcal`;
  return (
    <DragSheet
      open={open}
      title="Dîner"
      subtitle={`${COUNTS[ideas.length]} de tes dîners${fits || ""}`}
      onClose={onClose}
    >
      <DinnerIdeas ideas={ideas} eaten={eaten} pending={pending} onAdd={onAdd} />
      <div className="mt-1.5">{children}</div>
    </DragSheet>
  );
}

/** Un dîner par ligne, ce que la journée deviendrait avec lui, et son « + ». */
export function DinnerIdeas({
  ideas,
  eaten,
  pending,
  onAdd,
}: {
  ideas: readonly DinnerIdea[];
  eaten: { calories: number; proteins: number };
  pending: boolean;
  onAdd: (idea: DinnerIdea) => void;
}) {
  return (
    <ul>
      {ideas.map((idea, i) => (
        <li key={idea.date} className="flex items-center gap-3 border-t border-white/[0.09] py-2.5">
          <FoodItem drawing={mealFoods(idea.rows)[0].family} size={46} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-[19px]">{idea.label}</span>
            <span className="mt-0.5 block text-[13px] leading-[17px] text-[#a9a9b8]">
              Journée : {kcal(eaten.calories + idea.calories)} kcal,{" "}
              {`${Math.round(eaten.proteins + idea.proteins)}\u00a0g`}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block font-card text-2xl font-bold leading-6 text-primary-bright">
              {idea.proteins} g<span className="sr-only"> de protéines</span>
            </span>
            <span className="block text-[12.5px] leading-4 text-[#c3c3cf]">
              {kcal(idea.calories)} kcal
            </span>
          </span>
          <RoundButton
            label={`Noter : ${idea.label}`}
            gold={i === 0}
            disabled={pending}
            onClick={() => onAdd(idea)}
          />
        </li>
      ))}
    </ul>
  );
}
