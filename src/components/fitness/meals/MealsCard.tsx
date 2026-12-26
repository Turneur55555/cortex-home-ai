import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Plus } from "lucide-react";
import { CARD_SURFACE } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { mealFoods, mealSummary, mealTotals } from "@/lib/nutrition/mealFoods";
import { MEAL_SLUGS } from "@/lib/nutrition/meals";
import { cn } from "@/lib/utils";
import { isLogged, type DayMeal } from "./dayMeal";
import { FoodItem } from "./FoodItem";

/**
 * Les cinq repas du jour, toujours visibles, un item chacun : l'aliment qui apporte le plus de
 * protéines (choix de Nathan sur maquettes, 26/12/2026). Un seul « + » est doré, celui du prochain
 * repas. Toucher un repas l'ouvre.
 */
export function MealsCard({
  meals,
  loading,
  next,
  opened,
  adding,
  onOpen,
  onAdd,
  detailOf,
  children,
}: {
  meals: DayMeal[];
  loading: boolean;
  next: string | null;
  opened: string | null;
  adding: boolean;
  onOpen: (meal: DayMeal) => void;
  onAdd: (meal: DayMeal) => void;
  /** Le contenu d'un repas ouvert. */
  detailOf: (meal: DayMeal) => ReactNode;
  /** Les compléments, à la suite des repas. */
  children: ReactNode;
}) {
  return (
    <section aria-label="Mes repas" className={`${CARD_SURFACE} overflow-hidden pl-[13px] pr-3`}>
      {loading ? (
        <ul aria-busy="true">
          {MEAL_SLUGS.map((slug) => (
            <li key={slug} className="flex h-[58px] items-center gap-3">
              <Skeleton className="h-11 w-11 rounded-full" />
              <Skeleton className="h-4 w-32 rounded-full" />
            </li>
          ))}
        </ul>
      ) : (
        <ul>
          {meals.map((meal) => {
            // Un dîner à choisir ouvre une feuille, pas la ligne.
            const canOpen = meal.ideas === 0;
            const isOpened = canOpen && meal.key === opened;
            return (
              <li key={meal.key} className="border-t border-white/[0.08] first:border-t-0">
                <MealRow
                  meal={meal}
                  isNext={meal.key === next}
                  opened={isOpened}
                  canOpen={canOpen}
                  adding={adding}
                  onOpen={() => onOpen(meal)}
                  onAdd={() => onAdd(meal)}
                />
                <AnimatePresence initial={false}>
                  {isOpened && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      {detailOf(meal)}
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      )}
      {children}
    </section>
  );
}

function MealRow({
  meal,
  isNext,
  opened,
  canOpen,
  adding,
  onOpen,
  onAdd,
}: {
  meal: DayMeal;
  isNext: boolean;
  opened: boolean;
  canOpen: boolean;
  adding: boolean;
  onOpen: () => void;
  onAdd: () => void;
}) {
  const logged = isLogged(meal);
  const rows = logged ? meal.entries : meal.offer;
  const foods = mealFoods(rows);
  const { names, others } = mealSummary(foods);
  const { calories, proteins } = mealTotals(rows);
  return (
    <div className="flex h-[57px] items-center gap-3">
      <button
        type="button"
        onClick={onOpen}
        aria-expanded={canOpen ? opened : undefined}
        aria-haspopup={meal.ideas > 0 ? "dialog" : undefined}
        className="flex h-full min-w-0 flex-1 items-center gap-3 text-left"
      >
        <FoodItem drawing={foods[0]?.family ?? "autre"} size={44} faded={!logged} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-base font-bold leading-5">{meal.label}</span>
            {meal.ideas > 0 && (
              <span className="shrink-0 rounded-full bg-primary-bright/[0.16] px-2 text-xs font-semibold leading-5 text-primary-bright">
                {meal.ideas} idée{meal.ideas > 1 ? "s" : ""}
              </span>
            )}
            {canOpen && (
              <ChevronDown
                aria-hidden
                className={cn(
                  "h-3.5 w-3.5 shrink-0 text-[#a9a9b8] transition-transform",
                  opened && "rotate-180",
                )}
              />
            )}
          </span>
          <span className="flex gap-1 text-[13px] leading-[18px] text-[#a9a9b8]">
            <span className="truncate">{names || "Rien de noté"}</span>
            {others && <span className="shrink-0">{others}</span>}
          </span>
        </span>
        {foods.length > 0 && (
          <span className="shrink-0 text-right">
            <span
              className={cn(
                "flex items-baseline justify-end gap-[3px] font-card text-2xl font-bold leading-[22px]",
                !logged && "text-[#c3c3cf]",
              )}
            >
              {Math.round(calories).toLocaleString("fr-FR")}
              <span className="font-sans text-xs font-normal text-[#a9a9b8]">kcal</span>
            </span>
            <span className="block text-[13px] font-semibold leading-[17px] text-primary-bright">
              {Math.round(proteins)} g<span className="sr-only"> de protéines</span>
            </span>
          </span>
        )}
        {logged && (
          <span className="flex w-11 shrink-0 justify-center text-primary-bright">
            <Check aria-hidden className="h-[22px] w-[22px]" strokeWidth={3} />
            <span className="sr-only">Noté</span>
          </span>
        )}
      </button>
      {!logged && (
        <RoundButton
          label={foods.length > 0 ? `Noter : ${meal.label}` : `Ajouter un aliment : ${meal.label}`}
          gold={isNext}
          disabled={adding}
          onClick={onAdd}
        />
      )}
    </div>
  );
}

/** Le « + » rond d'une ligne. */
export function RoundButton({
  label,
  gold = false,
  disabled,
  onClick,
}: {
  label: string;
  gold?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors active:scale-95 disabled:opacity-60",
        gold ? "bg-primary-bright text-[#191204]" : "bg-white/[0.09]",
      )}
    >
      <Plus aria-hidden className="h-5 w-5" strokeWidth={2.6} />
    </button>
  );
}
