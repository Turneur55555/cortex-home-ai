import { useMemo } from "react";
import { Check, Loader2, Plus, Search, X } from "lucide-react";
import { FoodSlot } from "@/components/fitness/meals/FoodItem";
import { SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useFoodSearch } from "@/hooks/useFoodSearch";
import { useTypicalGrams } from "@/hooks/useNutritionHabits";
import { useUsedFoodsSearch } from "@/hooks/useUsedFoods";
import { catalogFoodIdOf } from "@/lib/nutrition/entrySource";
import { foodFromSuggestion, foodMacros, type FridgeFood } from "@/lib/nutrition/fridge";
import { foodKey, plainFoodName } from "@/lib/nutrition/habits";
import { isProteinRich } from "@/lib/nutrition/mealFoods";
import { startingGrams } from "@/lib/nutrition/weight";
import type { FoodSuggestion } from "@/services/foodSuggestion";
import { cn } from "@/lib/utils";
import { kcal, weight } from "./FridgeShelves";

/**
 * Tout le reste : « Mes aliments » tant qu'on n'a rien tapé, puis son historique entier et le catalogue.
 * Un aliment introuvable se crée d'ici.
 */
export function FoodSearch({
  query,
  onQuery,
  customFoods,
  isOut,
  onToggle,
  onCreate,
  onClose,
}: {
  query: string;
  onQuery: (query: string) => void;
  customFoods: readonly FoodSuggestion[];
  isOut: (food: FridgeFood) => boolean;
  onToggle: (food: FridgeFood) => void;
  onCreate: (name: string) => void;
  onClose: () => void;
}) {
  const typed = query.trim();
  const searching = typed.length >= 2;
  const typical = useTypicalGrams();
  const { data: used, isLoading: usedLoading } = useUsedFoodsSearch(query);
  const { results, loading, error } = useFoodSearch(query, searching);

  const foods = useMemo(() => {
    const mine = new Map(customFoods.map((food) => [foodKey(food.name), food]));
    const wanted = plainFoodName(typed);
    // Ce qu'il mange en ce moment d'abord : les poids habituels suivent les dernières prises.
    const recent = new Map([...typical.keys()].map((key, i) => [key, i]));
    const rank = (food: FoodSuggestion) => recent.get(foodKey(food.name)) ?? recent.size;
    const known = [...customFoods].sort((a, b) => rank(a) - rank(b));
    const list = searching
      ? [
          ...known.filter((food) => plainFoodName(food.name).includes(wanted)),
          ...(used ?? []),
          ...results,
        ]
      : known;
    const seen = new Set<string>();
    return list.flatMap((food) => {
      const key = foodKey(food.name);
      if (seen.has(key)) return [];
      seen.add(key);
      // La version corrigée dans « Mes aliments » prime sur les autres.
      const kept = mine.get(key) ?? food;
      return [
        foodFromSuggestion(kept, startingGrams(kept, typical.get(key)), catalogFoodIdOf(kept)),
      ];
    });
  }, [customFoods, used, results, searching, typed, typical]);

  const busy = searching && (loading || usedLoading);
  return (
    <div className="absolute inset-0 z-10 flex flex-col bg-background px-5 pt-[var(--screen-top)]">
      <div className="flex shrink-0 gap-2.5">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-2xl bg-white/[0.11] pl-3.5">
          <Search aria-hidden className="h-[18px] w-[18px] shrink-0 text-[#a9a9b8]" />
          <input
            type="text"
            autoFocus
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Chercher un aliment"
            placeholder="Chercher un aliment"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            className="h-full min-w-0 flex-1 bg-transparent text-base font-semibold outline-none placeholder:font-normal placeholder:text-[#a9a9b8]"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQuery("")}
              aria-label="Effacer"
              className="flex h-11 w-11 shrink-0 items-center justify-center text-[#a9a9b8]"
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          )}
        </label>
        <button type="button" onClick={onClose} className={SOFT_BUTTON}>
          Frigo
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[calc(12rem+env(safe-area-inset-bottom)+var(--keyboard-inset,0px))] pt-4">
        {!searching && foods.length > 0 && (
          <h2 className="pb-2 text-[15px] font-bold">Mes aliments</h2>
        )}
        <ul>
          {foods.map((food) => {
            const out = isOut(food);
            const macros = foodMacros(food);
            return (
              <li key={food.name} className="border-t border-white/[0.08] first:border-t-0">
                <button
                  type="button"
                  aria-pressed={out}
                  onClick={() => onToggle(food)}
                  className="flex min-h-[62px] w-full items-center gap-3 text-left active:opacity-70"
                >
                  <FoodSlot drawing={food.family} rich={isProteinRich(macros)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold leading-5">
                      {food.name}
                    </span>
                    <span className="block truncate text-[13px] leading-[17px] text-[#a9a9b8]">
                      {weight(food.grams ?? 0)}, {kcal(macros.calories)},{" "}
                      {Math.round(macros.proteins ?? 0)} g de protéines
                    </span>
                  </span>
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                      out ? "bg-primary-glow text-[#191204]" : "bg-white/[0.09]",
                    )}
                  >
                    {out ? (
                      <Check aria-hidden className="h-[18px] w-[18px]" strokeWidth={3} />
                    ) : (
                      <Plus aria-hidden className="h-[18px] w-[18px]" strokeWidth={2.6} />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {busy && (
          <p className={`flex items-center justify-center gap-2 py-4 ${SOFT_TEXT}`}>
            <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
            Recherche dans le catalogue
          </p>
        )}
        {searching && error && !busy && (
          <p className={`py-3 ${SOFT_TEXT}`}>
            Le catalogue ne répond pas. Réessaie dans un instant.
          </p>
        )}
        {searching && !busy && !error && foods.length === 0 && (
          <p className={`py-3 ${SOFT_TEXT}`}>Aucun aliment à ce nom.</p>
        )}
        <button
          type="button"
          onClick={() => onCreate(typed)}
          className={`${SOFT_BUTTON} mt-3 h-12 w-full gap-1.5`}
        >
          <Plus aria-hidden className="h-4 w-4 shrink-0" />
          <span className="truncate">{typed ? `Créer « ${typed} »` : "Créer un aliment"}</span>
        </button>
      </div>
    </div>
  );
}
