import type { ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";
import { isLogged, type DayMeal } from "@/components/fitness/meals/dayMeal";
import { DinnerIdeas } from "@/components/fitness/meals/DinnerIdeasSheet";
import { FoodItem } from "@/components/fitness/meals/FoodItem";
import { RoundButton } from "@/components/fitness/meals/MealsCard";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useMealMonth } from "@/hooks/useMealMonth";
import { dayMonth } from "@/lib/fitness/pilot";
import type { DinnerIdea } from "@/lib/nutrition/dinnerIdeas";
import { mealFoods, mealSummary, mealTotals } from "@/lib/nutrition/mealFoods";
import { missingMeal } from "@/lib/nutrition/mealMonth";
import type { MealSlug } from "@/lib/nutrition/meals";
import { cn } from "@/lib/utils";

const whole = (value: number) => Math.round(value).toLocaleString("fr-FR");

/**
 * Une journée de l'historique, et de quoi la finir sans le quitter : le repas qui manque, tes anciens dîners d'un
 * toucher, la photo, la voix, ou « rien d'autre ce jour-là ». Finie, elle mène à la suivante.
 */
export function DaySheet({
  open,
  date,
  today,
  loading,
  isComplete,
  meals,
  dinners,
  eaten,
  pending,
  quickAdd,
  onAddDinner,
  onAddOffer,
  onNothingElse,
  onOpenDay,
  onShowPage,
  onClose,
}: {
  open: boolean;
  date: string;
  today: string;
  loading: boolean;
  isComplete: boolean;
  meals: readonly DayMeal[];
  dinners: readonly DinnerIdea[];
  eaten: { calories: number; proteins: number };
  pending: boolean;
  /** Photo, dictée, recherche, pour ce repas. */
  quickAdd: (meal: MealSlug) => ReactNode;
  onAddDinner: (idea: DinnerIdea) => void;
  /** Le repas habituel, d'un toucher. */
  onAddOffer: (meal: DayMeal) => void;
  /** Rien d'autre n'a été mangé : la journée compte telle quelle. */
  onNothingElse: () => void;
  onOpenDay: (date: string) => void;
  /** Quitter l'historique pour la journée en entier. */
  onShowPage: () => void;
  onClose: () => void;
}) {
  const { month } = useMealMonth();
  const logged = meals.filter(isLogged);
  const slug = missingMeal(new Set(logged.map((meal) => meal.slug)));
  const missing =
    !isComplete && date !== today ? meals.find((meal) => meal.slug === slug) : undefined;
  const next = month?.toFinish.find((day) => day.date !== date);
  const weekday = new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long" });

  return (
    <DragSheet
      open={open}
      title={`${weekday[0].toUpperCase()}${weekday.slice(1)} ${Number(date.slice(8))}`}
      subtitle={
        loading
          ? undefined
          : logged.length === 0
            ? "Rien de noté"
            : `${whole(eaten.calories)} kcal, ${whole(eaten.proteins)} g de protéines`
      }
      onClose={onClose}
    >
      {loading ? (
        <Skeleton aria-busy="true" className="mb-4 h-56 w-full rounded-3xl" />
      ) : (
        <div className="flex flex-col gap-4 pb-2">
          {logged.length > 0 && (
            <ul>
              {logged.map((meal) => (
                <MealLine key={meal.key} meal={meal} />
              ))}
            </ul>
          )}

          {missing && (
            <section
              aria-label="Le repas qui manque"
              className="rounded-3xl border border-warning/50 bg-[color-mix(in_oklab,var(--warning)_9%,#0b0a10)] p-4"
            >
              <h3 className="font-card text-[25px] font-extrabold leading-tight">
                Il manque le {missing.label.toLowerCase()}
              </h3>
              <p className={cn(SOFT_TEXT, "mb-2")}>
                Seulement si tu t'en souviens : une journée devinée fausse tes moyennes.
              </p>
              {missing.ideas > 0 ? (
                <DinnerIdeas ideas={dinners} eaten={eaten} pending={pending} onAdd={onAddDinner} />
              ) : (
                missing.offer.length > 0 && (
                  <MealLine
                    meal={missing}
                    action={
                      <RoundButton
                        label={`Noter : ${missing.label}`}
                        gold
                        disabled={pending}
                        onClick={() => onAddOffer(missing)}
                      />
                    }
                  />
                )
              )}
              {missing.slug && <div className="mt-2">{quickAdd(missing.slug)}</div>}
              {logged.length > 0 && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={onNothingElse}
                  className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 text-[14px] font-semibold text-[#d6cfc2] disabled:opacity-60"
                >
                  {pending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
                  Je n'ai rien mangé d'autre ce jour-là
                </button>
              )}
            </section>
          )}

          {isComplete && (
            <p className={cn(SOFT_TEXT, "flex items-center justify-center gap-2")}>
              <Check aria-hidden className="h-5 w-5 text-primary-bright" strokeWidth={3} />
              Journée complète, elle compte dans tes moyennes.
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onShowPage} className={cn(SOFT_BUTTON, "h-12 flex-1")}>
              Ouvrir la journée
            </button>
            {isComplete && next && (
              <button
                type="button"
                onClick={() => onOpenDay(next.date)}
                className={cn(MAIN_BUTTON, "h-12 flex-1")}
              >
                Finir le {dayMonth(next.date, "short")}
              </button>
            )}
          </div>
        </div>
      )}
    </DragSheet>
  );
}

const SHOWN_DRAWINGS = 3;

/** Un repas sur une ligne : ses aliments dessinés, son nom, ses calories et ses protéines. */
function MealLine({ meal, action }: { meal: DayMeal; action?: ReactNode }) {
  const rows = isLogged(meal) ? meal.entries : meal.offer;
  const foods = mealFoods(rows);
  const { names, others } = mealSummary(foods);
  const { calories, proteins } = mealTotals(rows);
  const Line = action ? "div" : "li";
  return (
    <Line className="flex min-h-[54px] items-center gap-2.5 border-t border-white/[0.08] first:border-t-0">
      <span className="flex w-[78px] shrink-0 -space-x-2.5">
        {foods.slice(0, SHOWN_DRAWINGS).map(({ label, family }) => (
          <FoodItem key={label} drawing={family} size={32} />
        ))}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] leading-4 text-[#a9a9b8]">{meal.label}</span>
        <span className="flex gap-1 text-[14.5px] font-semibold leading-[18px]">
          <span className="truncate">{names}</span>
          {others && <span className="shrink-0">{others}</span>}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-card text-[21px] font-bold leading-[21px]">
          {whole(calories)}
          <span className="sr-only"> kcal</span>
        </span>
        <span className="block text-[13px] font-semibold leading-4 text-primary-bright">
          {whole(proteins)} g<span className="sr-only"> de protéines</span>
        </span>
      </span>
      {action}
    </Line>
  );
}
