import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { format, parseISO, subDays } from "date-fns";
import { useNavigate } from "@tanstack/react-router";
import {
  useAddNutrition,
  useCopyNutritionDay,
  useCopyNutritionMeal,
  useDeleteNutrition,
  useDeleteNutritionMeal,
  useNutrition,
  useNutritionGoals,
  useUpdateNutrition,
} from "@/hooks/use-fitness";
import type { JournalEntry } from "@/hooks/useNutritionData";
import { useNutritionTotals } from "@/hooks/useNutritionTotals";
import { useNutritionHabits, useNutritionHabitsHistory } from "@/hooks/useNutritionHabits";
import { useAddMealEntries } from "@/hooks/useAddMealEntries";
import { useAutoSaveFrequentFoods } from "@/hooks/useAutoSaveFrequentFoods";
import { useCreateSavedMeal } from "@/hooks/use-saved-meals";
import { useClosedNutritionDates, useSetNutritionDayClosed } from "@/hooks/useNutritionDayClosures";
import {
  hasMainMeals,
  dayCompletion,
  isCompleteDay,
  shouldWarnBeforeCopying,
} from "@/lib/nutrition/dayCompletion";
import { dinnerEntries, dinnerIdeas, type DinnerIdea } from "@/lib/nutrition/dinnerIdeas";
import { byProteins, fitsRemaining, nextMealToLog } from "@/lib/nutrition/mealFoods";
import { MEAL_LABELS, MEAL_SLUGS, isMealSlug, type MealSlug } from "@/lib/nutrition/meals";
import { shouldOfferQuickAi } from "@/lib/nutrition/quickAiOffer";
import { groupBy } from "@/lib/groupBy";
import { vibrate } from "@/lib/haptics";

import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON } from "@/components/shared/noteStyles";
import { FridgeScreen } from "@/components/fitness/fridge/FridgeScreen";
import { GoalsSheet } from "@/components/fitness/GoalsSheet";
import { NutritionAnalysisSheet } from "@/components/fitness/NutritionAnalysisSheet";
import { WeightEditModal } from "@/components/fitness/WeightEditModal";
import { DaySheet } from "@/components/fitness/history/DaySheet";
import { PlateHistory } from "@/components/fitness/history/PlateHistory";
import { UnfinishedDays } from "@/components/fitness/history/UnfinishedDays";
import { RecipeImportSheet } from "@/components/fitness/RecipeImportSheet";
import { RecipeNotebook } from "@/components/fitness/notebook/RecipeNotebook";
import { isLogged, type DayMeal } from "@/components/fitness/meals/dayMeal";
import { DayClosureCard } from "@/components/fitness/meals/DayClosureCard";
import { DayHeader } from "@/components/fitness/meals/DayHeader";
import { DinnerIdeasSheet } from "@/components/fitness/meals/DinnerIdeasSheet";
import { LoggedMeal, OfferedMeal } from "@/components/fitness/meals/MealDetail";
import { MealsCard } from "@/components/fitness/meals/MealsCard";
import {
  NutritionToolsSheet,
  type NutritionTool,
} from "@/components/fitness/meals/NutritionToolsSheet";
import { QuickAddBar } from "@/components/fitness/meals/QuickAddBar";
import { RemainingCard } from "@/components/fitness/meals/RemainingCard";
import { SupplementRows } from "@/components/fitness/meals/SupplementRows";
import { MealViewfinder } from "@/components/fitness/viewfinder/MealViewfinder";

/** Valeurs et quantité d'une ligne du journal, complétées quand elle date d'avant les colonnes /100 g. */
const portionOf = (m: JournalEntry) => ({
  food_id: m.food_id,
  calories: m.calories,
  proteins: m.proteins,
  carbs: m.carbs,
  fats: m.fats,
  base_calories: m.base_calories ?? m.calories,
  base_proteins: m.base_proteins ?? m.proteins,
  base_carbs: m.base_carbs ?? m.carbs,
  base_fats: m.base_fats ?? m.fats,
  serving_count: m.serving_count ?? 1,
  consumed_quantity: m.consumed_quantity,
  consumed_unit: m.consumed_unit,
  consumed_grams_per_unit: m.consumed_grams_per_unit,
});

/** De quoi ajouter à nouveau une ligne du journal, à la date voulue. */
const entryCopy = (m: JournalEntry) => ({
  ...portionOf(m),
  name: m.name ?? "",
  meal: m.meal ?? "collation",
  percentage_consumed: m.percentage_consumed ?? 100,
  entry_source: m.entry_source,
});

export function NutritionTab({
  initialDate,
  initialPhoto = false,
}: {
  /** Jour demandé dans l'URL (`?jour=`) : « Dîner d'hier », depuis l'Accueil. */
  initialDate?: string;
  /** `?ajout=photo` : ouvre la photo du dîner d'office. */
  initialPhoto?: boolean;
} = {}) {
  const today = format(new Date(), "yyyy-MM-dd");
  const [date, setDate] = useState(initialDate ?? today);
  const previousDate = format(subDays(parseISO(date), 1), "yyyy-MM-dd");
  const navigate = useNavigate();
  const { data, isLoading } = useNutrition(date);
  // La veille du jour affiché : sa complétude décide si « Copier hier » doit
  // prévenir, et sa lecture hydrate le store local que la copie relit.
  const { data: previousData } = useNutrition(previousDate);
  const { data: goals, isLoading: goalsLoading } = useNutritionGoals();
  const del = useDeleteNutrition();
  const readd = useAddNutrition();
  const { addMeal, isPending: addingMeal } = useAddMealEntries();
  const update = useUpdateNutrition();
  const copyDay = useCopyNutritionDay();
  const copyMeal = useCopyNutritionMeal();
  const deleteMeal = useDeleteNutritionMeal();
  const createSavedMeal = useCreateSavedMeal();
  const { habitualMeals } = useNutritionHabits(date);
  const { data: habitsHistory } = useNutritionHabitsHistory();
  // Tout aliment saisi au moins deux fois rejoint « Mes aliments ».
  useAutoSaveFrequentFoods();
  const closedDates = useClosedNutritionDates();
  const setDayClosed = useSetNutritionDayClosed();

  const isFuture = date > today;
  const completion = dayCompletion({
    hasEntries: (data?.length ?? 0) > 0,
    hasMainMeals: hasMainMeals(new Set((data ?? []).map((r) => r.meal))),
    closed: closedDates.has(date),
  });
  const previousCompletion = dayCompletion({
    hasEntries: (previousData?.length ?? 0) > 0,
    hasMainMeals: hasMainMeals(new Set((previousData ?? []).map((r) => r.meal))),
    closed: closedDates.has(previousDate),
  });

  const [openedMeal, setOpenedMeal] = useState<string | null>(null);
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [confirmDeleteMeal, setConfirmDeleteMeal] = useState<DayMeal | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyFrom, setCopyFrom] = useState(() => format(subDays(new Date(), 1), "yyyy-MM-dd"));
  // L'historique. `back` : la journée à retrouver en le fermant ; `dayOpen` : celle qu'il affiche, par-dessus.
  const [history, setHistory] = useState<{ back: string } | null>(null);
  const [dayOpen, setDayOpen] = useState(false);
  // Le frigo : `meal` présent quand on l'ouvre depuis un repas.
  const [fridge, setFridge] = useState<{ meal?: MealSlug } | null>(null);
  // Le viseur : `meal` est le repas d'où l'on vient, pré-sélectionné au lieu d'un repas deviné.
  const [viewfinder, setViewfinder] = useState<{
    meal: MealSlug | null;
    startWith: "camera" | "voice";
  } | null>(initialPhoto ? { meal: "diner", startWith: "camera" } : null);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [weightEditItem, setWeightEditItem] = useState<JournalEntry | null>(null);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [recipeImportOpen, setRecipeImportOpen] = useState(false);
  // Le carnet de recettes : `openOn` est la recette tout juste importée, dont la page s'ouvre.
  const [notebook, setNotebook] = useState<{ openOn: string | null } | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);

  const showDate = (target: string) => {
    setDate(target);
    setOpenedMeal(null);
  };
  const openHistory = () => setHistory({ back: date });
  const openHistoryDay = (target: string) => {
    showDate(target);
    setDayOpen(true);
  };
  const leaveHistory = (shown: string) => {
    setDayOpen(false);
    setHistory(null);
    showDate(shown);
  };
  /** Le frigo ou le viseur se referme sur la journée de l'historique d'où l'on venait. */
  const backToDay = () => setDayOpen(history !== null);

  const { totals, remaining } = useNutritionTotals(data, goals);

  // Le soir (ou dès que le déjeuner est noté), le dîner vide propose trois anciens dîners qui rentrent
  // dans ce qu'il reste. Aucun ne rentre : le dîner habituel, sans rien forcer.
  const hasLunch = (data ?? []).some((r) => r.meal === "dejeuner");
  const remainingCalories = remaining?.calories ?? null;
  const remainingProteins =
    goals?.proteins != null ? Math.max(0, Math.round(goals.proteins - totals.proteins)) : null;
  const offerDinner =
    !isFuture &&
    (hasLunch || shouldOfferQuickAi({ meal: "diner", date, today, hour: new Date().getHours() }));
  const dinners = useMemo(
    () =>
      offerDinner
        ? dinnerIdeas({ history: habitsHistory ?? [], date, remainingCalories, remainingProteins })
        : [],
    [offerDinner, habitsHistory, date, remainingCalories, remainingProteins],
  );

  // Les 5 repas sont TOUJOURS affichés, notés ou non : un dîner vide doit
  // se voir (mesure du 01/11/2026 : dîner saisi 7 jours sur 27). Les repas hors
  // créneaux standards suivent, tels quels.
  const meals = useMemo((): DayMeal[] => {
    const byMeal = groupBy(data ?? [], (m) => m.meal ?? "autre");
    const mealOf = (key: string, slug: MealSlug | null): DayMeal => {
      const entries = [...(byMeal.get(key) ?? [])].sort(byProteins);
      const ideas = slug === "diner" && entries.length === 0 ? dinners : [];
      const habit = (slug && !isFuture && habitualMeals[slug]?.items) || [];
      return {
        key,
        slug,
        label: slug ? MEAL_LABELS[slug] : "Autre",
        entries,
        offer: ideas[0]?.rows ?? habit.map((item) => item.entry).sort(byProteins),
        ideas: ideas.length,
      };
    };
    return [
      ...MEAL_SLUGS.map((slug) => mealOf(slug, slug)),
      ...[...byMeal.keys()].filter((key) => !isMealSlug(key)).map((key) => mealOf(key, null)),
    ];
  }, [data, dinners, habitualMeals, isFuture]);

  // Une journée bouclée n'attend plus rien, et un repas habituel qui dépasse les calories restantes ne
  // s'encourage pas : aucun « + » doré. Le « + » gris le note quand même.
  const mealAwaited = closedDates.has(date)
    ? null
    : nextMealToLog(
        meals.flatMap((meal) => (meal.slug ? [{ key: meal.slug, logged: isLogged(meal) }] : [])),
      );

  const awaitedOffer = meals.find((meal) => meal.key === mealAwaited)?.offer ?? [];
  const nextMeal = fitsRemaining(awaitedOffer, remainingCalories) ? mealAwaited : null;

  const openViewfinder = (meal: MealSlug | null, startWith: "camera" | "voice") => {
    setIdeasOpen(false);
    setDayOpen(false);
    setViewfinder({ meal, startWith });
  };
  const closeViewfinder = () => {
    setViewfinder(null);
    backToDay();
  };
  const openFridge = (slot: MealSlug | null) => {
    setIdeasOpen(false);
    setDayOpen(false);
    setFridge(slot ? { meal: slot } : {});
  };
  const closeFridge = () => {
    setFridge(null);
    backToDay();
  };
  /** Photo, Dicter, Chercher : pour un repas précis, ou pour celui de l'heure qu'il est (`null`). */
  const quickAdd = (slot: MealSlug | null) => (
    <QuickAddBar
      meal={slot ? MEAL_LABELS[slot] : undefined}
      onPhoto={() => openViewfinder(slot, "camera")}
      onDictate={() => openViewfinder(slot, "voice")}
      onSearch={() => openFridge(slot)}
    />
  );

  const addDinner = (idea: DinnerIdea) => {
    setIdeasOpen(false);
    addMeal(date, "diner", dinnerEntries(idea));
  };
  /** Ce que la ligne montre, en un appui — annulable. Rien à montrer : le frigo. */
  const addOffer = ({ slug, offer, ideas }: DayMeal) => {
    const habit = slug ? habitualMeals[slug] : undefined;
    if (ideas > 0) addDinner(dinners[0]);
    else if (slug && habit && offer.length > 0)
      addMeal(
        date,
        slug,
        habit.items.map((item) => item.entry),
      );
    else openFridge(slug);
  };

  const handleDelete = (m: JournalEntry) => {
    del.mutate(m.id, {
      onSuccess: () => {
        toast("Aliment supprimé", {
          action: {
            label: "Annuler",
            onClick: () => readd.mutate({ ...entryCopy(m), date: m.date }),
          },
          duration: 6000,
        });
      },
    });
  };

  const handleMove = (item: JournalEntry, target: MealSlug) => {
    if (item.meal === target) return;
    update.mutate({ id: item.id, patch: { meal: target }, date });
  };

  const saveAsModel = (meal: DayMeal, name: string, done: () => void) =>
    createSavedMeal.mutate(
      {
        name,
        meal: meal.slug,
        items: meal.entries.map((m) => ({ ...portionOf(m), name: m.name ?? "Aliment" })),
      },
      { onSuccess: done },
    );

  const detailOf = (meal: DayMeal) =>
    isLogged(meal) ? (
      <LoggedMeal
        label={meal.label}
        entries={meal.entries}
        foodActions={{
          busy: del.isPending || readd.isPending || update.isPending,
          onEdit: setWeightEditItem,
          onRepeat: (m) => readd.mutate({ ...entryCopy(m), date, percentage_consumed: 100 }),
          onMove: handleMove,
          onDelete: handleDelete,
        }}
        mealActions={{
          onAddFood: meal.slug ? () => openFridge(meal.slug) : undefined,
          onCopyYesterday: () => copyMeal.mutate({ from: previousDate, to: date, meal: meal.key }),
          onDelete: () => setConfirmDeleteMeal(meal),
          saving: createSavedMeal.isPending,
          onSave: (name, done) => saveAsModel(meal, name, done),
        }}
      />
    ) : (
      <OfferedMeal foods={meal.offer}>{quickAdd(meal.slug)}</OfferedMeal>
    );

  const copyPreviousDay = () => copyDay.mutate({ from: previousDate, to: date });

  const toggleDayClosed = (closed: boolean) => {
    setDayClosed.mutate(
      { date, closed },
      {
        onSuccess: (result) => {
          if (result !== "created") return;
          vibrate([20, 40, 20]);
          toast.success("Journée bouclée", {
            description: "Elle compte dans tes moyennes.",
          });
        },
      },
    );
  };

  const runTool = (tool: NutritionTool) => {
    setToolsOpen(false);
    if (tool === "manual") openFridge(null);
    else if (tool === "camera" || tool === "voice") openViewfinder(null, tool);
    else if (tool === "import-recipe") setRecipeImportOpen(true);
    else if (tool === "recipes") setNotebook({ openOn: null });
    else if (tool === "analysis") setAnalysisOpen(true);
    else if (tool === "history") openHistory();
    else if (tool === "goals") setGoalsOpen(true);
    else if (tool === "supplements") {
      void navigate({ to: "/corps", search: { ouvre: "complements" } });
    } else if (tool === "copy-day") setCopyOpen(true);
    // Une veille incomplète (sans déjeuner ou dîner, ni clôture) recopiée fabriquerait
    // une seconde journée incomplète : on prévient d'abord.
    else if (shouldWarnBeforeCopying(previousCompletion)) {
      toast.warning("La veille est incomplète", {
        description:
          "Il y manque le déjeuner ou le dîner : la copier reproduirait une journée incomplète.",
        action: { label: "Copier quand même", onClick: copyPreviousDay },
        duration: 8000,
      });
    } else copyPreviousDay();
  };

  return (
    <section className="flex flex-col gap-3">
      <DayHeader
        date={date}
        today={today}
        onChange={showDate}
        onOpenTools={() => setToolsOpen(true)}
      />
      <RemainingCard
        eaten={totals}
        goals={goals}
        loading={goalsLoading}
        isPast={date < today}
        onSetGoals={() => setGoalsOpen(true)}
      />
      <MealsCard
        meals={meals}
        loading={isLoading}
        next={nextMeal}
        opened={openedMeal}
        adding={addingMeal}
        onOpen={(meal) =>
          meal.ideas > 0
            ? setIdeasOpen(true)
            : setOpenedMeal((current) => (current === meal.key ? null : meal.key))
        }
        onAdd={addOffer}
        detailOf={detailOf}
      >
        <SupplementRows date={date} />
      </MealsCard>
      {/* Aujourd'hui, le repas se devine à l'heure ; un autre jour, c'est celui qui manque. */}
      {quickAdd(date === today ? null : nextMeal)}
      {!isLoading && !isFuture && completion !== "empty" && (
        <DayClosureCard
          completion={completion}
          isToday={date === today}
          pending={setDayClosed.isPending}
          onSetClosed={toggleDayClosed}
        />
      )}
      {date === today && <UnfinishedDays onOpen={openHistory} />}

      <DinnerIdeasSheet
        open={ideasOpen && dinners.length > 0}
        ideas={dinners}
        eaten={totals}
        remainingCalories={remainingCalories}
        pending={addingMeal}
        onAdd={addDinner}
        onClose={() => setIdeasOpen(false)}
      >
        {quickAdd("diner")}
      </DinnerIdeasSheet>
      <NutritionToolsSheet
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        onSelect={runTool}
      />

      {fridge && (
        <FridgeScreen
          initialMeal={fridge.meal}
          loggedMeals={new Set((data ?? []).map((row) => row.meal))}
          left={{ calories: remainingCalories, proteins: remainingProteins }}
          pending={addingMeal}
          onNote={(slot, entries) => addMeal(date, slot, entries, closeFridge)}
          onOtherWay={(way, slot) => {
            setFridge(null);
            openViewfinder(slot, way);
          }}
          onClose={closeFridge}
        />
      )}
      {goalsOpen && <GoalsSheet current={goals ?? null} onClose={() => setGoalsOpen(false)} />}
      {history && (
        <>
          <PlateHistory
            goals={goals}
            onOpenDay={openHistoryDay}
            onClose={() => leaveHistory(history.back)}
          />
          <DaySheet
            open={dayOpen}
            date={date}
            today={today}
            loading={isLoading}
            isComplete={isCompleteDay(completion)}
            meals={meals}
            dinners={dinners}
            eaten={totals}
            pending={addingMeal || setDayClosed.isPending}
            quickAdd={quickAdd}
            onAddDinner={addDinner}
            onAddOffer={addOffer}
            onNothingElse={() => toggleDayClosed(true)}
            onOpenDay={openHistoryDay}
            onShowPage={() => leaveHistory(date)}
            onClose={() => setDayOpen(false)}
          />
        </>
      )}
      {viewfinder && (
        <MealViewfinder
          initialMeal={viewfinder.meal}
          startWith={viewfinder.startWith}
          left={{ calories: remainingCalories, proteins: remainingProteins }}
          pending={addingMeal}
          onNote={(slot, entries) => addMeal(date, slot, entries, closeViewfinder)}
          onClose={closeViewfinder}
        />
      )}
      {analysisOpen && <NutritionAnalysisSheet onClose={() => setAnalysisOpen(false)} />}
      {recipeImportOpen && (
        <RecipeImportSheet
          onSaved={(openOn) => setNotebook({ openOn })}
          onClose={() => setRecipeImportOpen(false)}
        />
      )}
      {notebook && (
        <RecipeNotebook
          date={date}
          openOn={notebook.openOn}
          pending={addingMeal}
          onNote={(slot, entries) => addMeal(date, slot, entries, () => setNotebook(null))}
          onClose={() => setNotebook(null)}
        />
      )}
      <DragSheet open={copyOpen} title="Copier une journée" onClose={() => setCopyOpen(false)}>
        <input
          type="date"
          aria-label="Journée à copier"
          value={copyFrom}
          onChange={(e) => setCopyFrom(e.target.value)}
          className="h-12 w-full rounded-2xl bg-white/[0.07] px-4 text-sm outline-none focus:ring-1 focus:ring-primary-bright"
        />
        <button
          type="button"
          disabled={copyDay.isPending || !copyFrom}
          onClick={() =>
            copyDay.mutate({ from: copyFrom, to: date }, { onSuccess: () => setCopyOpen(false) })
          }
          className={`${MAIN_BUTTON} mt-3 w-full gap-1.5`}
        >
          {copyDay.isPending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          Copier ici
        </button>
      </DragSheet>
      {weightEditItem && (
        <WeightEditModal
          item={weightEditItem}
          date={date}
          onClose={() => setWeightEditItem(null)}
        />
      )}
      {confirmDeleteMeal && (
        <ConfirmDialog
          title={`Supprimer « ${confirmDeleteMeal.label} » ?`}
          message="Cette action est irréversible. Tous ses aliments seront supprimés."
          confirmLabel="Supprimer"
          pending={deleteMeal.isPending}
          onCancel={() => setConfirmDeleteMeal(null)}
          onConfirm={() =>
            deleteMeal.mutate(
              { date, meal: confirmDeleteMeal.key },
              { onSuccess: () => setConfirmDeleteMeal(null) },
            )
          }
        />
      )}
    </section>
  );
}
