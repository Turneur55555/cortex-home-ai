import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ArrowLeft, Camera, ChevronDown, Mic, Plus, ScanBarcode, Search } from "lucide-react";
import { EditFoodSheet } from "@/components/fitness/EditFoodSheet";
import { MealSelect } from "@/components/fitness/MealSelect";
import { HeaderButton } from "@/components/fitness/cards/CardScreen";
import { Portal } from "@/components/Portal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useAddFavorite,
  useDeleteFavorite,
  useNutritionFavorites,
} from "@/hooks/use-nutrition-favorites";
import { useSavedMeals } from "@/hooks/use-saved-meals";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useCustomFoods } from "@/hooks/useCustomFoods";
import { useNutritionHabitsHistory } from "@/hooks/useNutritionHabits";
import { localDateYMD } from "@/lib/dates";
import {
  buildFridge,
  foodMacros,
  fridgeEntry,
  portionFood,
  type FridgeBox,
  type FridgeFood,
  type ShelfId,
} from "@/lib/nutrition/fridge";
import { foodKey } from "@/lib/nutrition/habits";
import { detectMealFromHour, isMealSlug, MEAL_LABELS, type MealSlug } from "@/lib/nutrition/meals";
import { saveLastWeight } from "@/lib/nutrition/weight";
import { cn } from "@/lib/utils";
import { BoxSheet } from "./BoxSheet";
import { CreateFoodSheet } from "./CreateFoodSheet";
import { FoodSearch } from "./FoodSearch";
import { BoxCell, FoodCell, ShelfRow } from "./FridgeShelves";
import { FridgeTray } from "./FridgeTray";
import { QuantitySheet } from "./QuantitySheet";
import { SaveDishSheet } from "./SaveDishSheet";
import { trayKey, useTray } from "./tray";

const SHELF_NAMES: Record<ShelfId, string> = {
  proteines: "Protéines",
  frais: "Frais",
  legumes: "Légumes",
  placard: "Placard",
  boissons: "Boissons",
  fruits: "Fruits",
};

type OtherWay = "scan" | "barcode" | "voice";
const OTHER_WAYS = [
  { way: "scan", label: "Photo", icon: Camera },
  { way: "barcode", label: "Code-barres", icon: ScanBarcode },
  { way: "voice", label: "Dicter", icon: Mic },
] as const;

/** Un repas enregistré en train de se composer. */
interface Composition {
  /** `null` : un nouveau repas. */
  savedId: string | null;
  name: string | null;
  meal: MealSlug;
  /** Ce qu'il contenait au départ : rien n'a changé, rien à confirmer. */
  start: readonly FridgeFood[];
  /** Le plateau d'avant, remis en place à la fin. */
  aside: readonly FridgeFood[];
}

/**
 * « LE FRIGO » (choix de Nathan sur trois maquettes, 29/12/2026) : ajouter un aliment sans chercher. Ses
 * plats en boîtes en haut, ses aliments rangés dessous, chacun à sa quantité habituelle. Un toucher les
 * sort, « Noter » écrit le tout. Garder le doigt dessus change la quantité ou ouvre la boîte.
 * Remplace la bibliothèque et ses quatre onglets.
 *
 * Composer ou modifier un repas enregistré se fait dans ce même frigo : on se sert, puis on lui donne
 * un nom. Rien ne va alors au journal.
 */
export function FridgeScreen({
  initialMeal,
  loggedMeals,
  left,
  pending,
  onNote,
  onOtherWay,
  onClose,
}: {
  /** Le repas d'où l'on vient ; absent, il se devine à l'heure. */
  initialMeal?: MealSlug;
  loggedMeals: ReadonlySet<string | null>;
  /** Ce qu'il reste à manger ce jour-là ; `null` sans objectif. */
  left: { calories: number | null; proteins: number | null };
  pending: boolean;
  onNote: (meal: MealSlug, entries: ReturnType<typeof fridgeEntry>[]) => void;
  onOtherWay: (way: OtherWay, meal: MealSlug) => void;
  onClose: () => void;
}) {
  useBodyScrollLock();
  const [meal, setMeal] = useState<MealSlug>(() => initialMeal ?? detectMealFromHour());
  const [query, setQuery] = useState<string | null>(null);
  const [sizing, setSizing] = useState<FridgeFood | null>(null);
  const [opened, setOpened] = useState<FridgeBox | null>(null);
  const [creating, setCreating] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState<FridgeFood | null>(null);
  const [composing, setComposing] = useState<Composition | null>(null);
  const [naming, setNaming] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const tray = useTray();
  // Le nom entier ne tient pas à côté des quatre boutons.
  const mealTitle = meal === "petit-dej" ? "Petit-déj" : MEAL_LABELS[meal];
  const title = composing ? (composing.name ?? "Nouveau repas") : mealTitle;

  const { data: history, isLoading } = useNutritionHabitsHistory();
  const { data: savedMeals } = useSavedMeals();
  const { data: customFoods } = useCustomFoods();
  const { data: favorites } = useNutritionFavorites();
  const addFavorite = useAddFavorite();
  const deleteFavorite = useDeleteFavorite();

  const mealLogged = loggedMeals.has(meal);
  const fridge = useMemo(
    () =>
      buildFridge({
        history: history ?? [],
        savedMeals: savedMeals ?? [],
        customFoods: customFoods ?? [],
        today: localDateYMD(),
        meal,
        missing:
          left.proteins == null || mealLogged
            ? null
            : { proteins: left.proteins, calories: left.calories },
      }),
    [history, savedMeals, customFoods, meal, left.proteins, left.calories, mealLogged],
  );
  const favoriteFoods = useMemo(
    () => (favorites ?? []).map((favorite) => portionFood(favorite, "favorite")),
    [favorites],
  );
  const empty =
    fridge.shelves.length +
      fridge.boxes.length +
      fridge.otherBoxes.length +
      favoriteFoods.length ===
    0;

  const layered = !!(sizing || opened || creating != null || correcting || naming || leaving);
  const compose = (savedId: string | null) => {
    const dish = savedMeals?.find((saved) => saved.id === savedId);
    const box = [...fridge.boxes, ...fridge.otherBoxes].find((b) => b.savedId === savedId);
    // Un nouveau repas part de ce qui est déjà sorti.
    const start = savedId ? (box?.foods ?? []) : tray.foods;
    setComposing({
      savedId,
      name: dish?.name ?? null,
      meal: isMealSlug(dish?.meal ?? "") ? (dish?.meal as MealSlug) : meal,
      start,
      aside: tray.foods,
    });
    tray.swap(start);
    setOpened(null);
  };
  const stopComposing = () => {
    if (composing) tray.swap(composing.aside);
    setComposing(null);
    setNaming(false);
    setLeaving(false);
  };
  const back = () => {
    if (!composing) return onClose();
    const same = (a: readonly FridgeFood[], b: readonly FridgeFood[]) =>
      a.length === b.length &&
      a.every((food) => b.some((f) => trayKey(f) === trayKey(food) && f.grams === food.grams));
    if (same(tray.foods, composing.start)) stopComposing();
    else setLeaving(true);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || layered) return;
      if (query != null) setQuery(null);
      else back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const toggleFood = (food: FridgeFood) => {
    const out = tray.matching(food);
    if (out.length > 0) tray.remove(...out);
    else tray.add(food);
  };
  const favoriteOf = (food: FridgeFood) =>
    favorites?.find((favorite) => foodKey(favorite.name) === foodKey(food.name));
  const toggleFavorite = (food: FridgeFood) => {
    const known = favoriteOf(food);
    if (known) deleteFavorite.mutate(known.id);
    else {
      const macros = foodMacros(food);
      addFavorite.mutate({
        ...macros,
        name: food.name,
        meal,
        calories: macros.calories == null ? null : Math.round(macros.calories),
      });
    }
    setSizing(null);
  };

  const foodCell = (food: FridgeFood) => (
    <FoodCell
      key={trayKey(food)}
      food={food}
      on={tray.matching(food).length > 0}
      onTap={() => toggleFood(food)}
      onHold={() => setSizing(tray.matching(food)[0] ?? food)}
    />
  );
  const boxCell = (box: FridgeBox, base: readonly string[]) => (
    <BoxCell
      key={box.id}
      box={box}
      base={base}
      on={tray.holds(box)}
      lit={!composing && box.id === fridge.bestBoxId && tray.foods.length === 0}
      onTap={() => tray.toggleBox(box)}
      onHold={() => (composing ? tray.toggleBox(box) : setOpened(box))}
    />
  );

  const note = () => {
    for (const food of tray.foods) if (food.grams != null) saveLastWeight(food.name, food.grams);
    onNote(meal, tray.foods.map(fridgeEntry));
  };

  return (
    <>
      <Portal>
        <div
          role="dialog"
          aria-modal="true"
          aria-label={composing ? "Composer un repas" : "Ajouter un aliment"}
          className="fixed inset-0 z-40 bg-background animate-in fade-in duration-200"
          // Un clic traverse les portails React : il ne doit jamais agir sur l'écran du dessous.
          onClick={(event) => event.stopPropagation()}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[500px] bg-gradient-glow opacity-60"
          />
          <div
            className="relative mx-auto flex h-full w-full max-w-[430px] flex-col overflow-hidden"
            style={
              {
                "--screen-top": "max(1rem, calc(env(safe-area-inset-top) + 0.375rem))",
                paddingTop: "var(--screen-top)",
              } as CSSProperties
            }
          >
            <header className="flex shrink-0 items-center gap-2.5 px-5 pb-2.5">
              <HeaderButton label="Retour" onClick={back}>
                <ArrowLeft aria-hidden className="h-5 w-5" />
              </HeaderButton>
              <div className="relative flex h-11 min-w-0 flex-1 items-center gap-1 rounded-xl focus-within:ring-2 focus-within:ring-primary-bright">
                <h1
                  className={cn(
                    "truncate font-extrabold tracking-tight",
                    title.length > 8 ? "text-[21px]" : "text-[24px] min-[390px]:text-[27px]",
                  )}
                >
                  {title}
                </h1>
                {!composing && (
                  <>
                    <ChevronDown
                      aria-hidden
                      className="h-[18px] w-[18px] shrink-0 text-[#c3c3cf]"
                    />
                    <MealSelect
                      value={meal}
                      onChange={setMeal}
                      label={null}
                      ariaLabel="Repas"
                      className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
                    />
                  </>
                )}
              </div>
              <div className="flex shrink-0 rounded-2xl bg-white/[0.11] px-0.5">
                <button
                  type="button"
                  aria-label="Chercher"
                  onClick={() => setQuery("")}
                  className="flex h-11 w-10 items-center justify-center active:scale-90"
                >
                  <Search aria-hidden className="h-5 w-5" />
                </button>
                {/* Photo, code-barres et dictée écrivent au journal : pas pendant qu'on compose. */}
                {(composing ? [] : OTHER_WAYS).map(({ way, label, icon: Icon }) => (
                  <button
                    key={way}
                    type="button"
                    aria-label={label}
                    onClick={() => onOtherWay(way, meal)}
                    className="flex h-11 w-10 items-center justify-center active:scale-90"
                  >
                    <Icon aria-hidden className="h-5 w-5" />
                  </button>
                ))}
              </div>
            </header>

            <div className="fridge relative mx-2.5 min-h-0 flex-1 overflow-hidden rounded-t-[36px]">
              <div
                className={cn(
                  "h-full overflow-y-auto overscroll-contain pt-[21px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
                  tray.foods.length > 0
                    ? "pb-[calc(11rem+env(safe-area-inset-bottom))]"
                    : "pb-[calc(1.5rem+env(safe-area-inset-bottom))]",
                )}
              >
                {isLoading ? (
                  <div aria-busy="true" className="flex flex-col gap-10 px-5 pt-6">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <Skeleton key={i} className="h-[68px] w-full rounded-2xl" />
                    ))}
                  </div>
                ) : (
                  <>
                    {fridge.boxes.length > 0 && (
                      <ShelfRow title={`Tes boîtes ${fridge.base.join(", ")}`.trim()}>
                        {fridge.boxes.map((box) => boxCell(box, fridge.base))}
                      </ShelfRow>
                    )}
                    {fridge.shelves.map(({ id, foods }) => (
                      <ShelfRow key={id} title={SHELF_NAMES[id]}>
                        {foods.map(foodCell)}
                      </ShelfRow>
                    ))}
                    {fridge.otherBoxes.length > 0 && (
                      <ShelfRow title="Tes autres plats">
                        {fridge.otherBoxes.map((box) => boxCell(box, []))}
                      </ShelfRow>
                    )}
                    {favoriteFoods.length > 0 && (
                      <ShelfRow title="Favoris">{favoriteFoods.map(foodCell)}</ShelfRow>
                    )}
                    <div className="px-5 pt-4 text-center">
                      <p className={SOFT_TEXT}>
                        {empty
                          ? "Ton frigo est vide. Cherche un premier aliment : il y restera."
                          : composing
                            ? "Sors ce que tu mets dans la boîte. Rien ne va dans ton journal."
                            : "Garde le doigt sur un aliment pour changer sa quantité, sur une boîte pour l'ouvrir."}
                      </p>
                      {(empty || !composing) && (
                        <button
                          type="button"
                          onClick={() => (empty ? setQuery("") : compose(null))}
                          className={`${SOFT_BUTTON} mt-3 gap-1.5`}
                        >
                          <Plus aria-hidden className="h-4 w-4" />
                          {empty ? "Chercher un aliment" : "Composer un repas"}
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

            {query != null && (
              <FoodSearch
                query={query}
                onQuery={setQuery}
                customFoods={customFoods ?? []}
                isOut={tray.has}
                onToggle={(food) => (tray.has(food) ? tray.remove(food) : tray.add(food))}
                onCreate={setCreating}
                onClose={() => setQuery(null)}
              />
            )}
            <FridgeTray
              foods={tray.foods}
              // Une recette ne se compare pas à ce qu'il reste ce soir.
              left={composing ? { calories: null, proteins: null } : left}
              action={composing ? "Enregistrer" : "Noter"}
              actionLabel={composing ? "Enregistrer le repas" : `Noter : ${MEAL_LABELS[meal]}`}
              pending={pending}
              onEdit={setSizing}
              onNote={composing ? () => setNaming(true) : note}
            />
          </div>
        </div>
      </Portal>

      {sizing && (
        <QuantitySheet
          key={trayKey(sizing)}
          food={sizing}
          inTray={tray.has(sizing)}
          isFavorite={!!favoriteOf(sizing)}
          onClose={() => setSizing(null)}
          onDone={(food) => {
            tray.add(food);
            setSizing(null);
          }}
          onRemove={() => {
            tray.remove(sizing);
            setSizing(null);
          }}
          onFavorite={toggleFavorite}
          onEditValues={
            sizing.grams == null
              ? undefined
              : () => {
                  setCorrecting(sizing);
                  setSizing(null);
                }
          }
        />
      )}
      {opened && (
        <BoxSheet
          box={opened}
          meal={meal}
          inTray={tray.holds(opened)}
          onClose={() => setOpened(null)}
          onTake={() => {
            tray.toggleBox(opened);
            setOpened(null);
          }}
          onEdit={() => compose(opened.savedId)}
        />
      )}
      {creating != null && (
        <CreateFoodSheet
          initialName={creating}
          onClose={() => setCreating(null)}
          onCreated={(food) => {
            tray.add(food);
            setCreating(null);
            setQuery(null);
          }}
        />
      )}
      {correcting && (
        <EditFoodSheet
          food={{
            id:
              customFoods?.find((food) => foodKey(food.name) === foodKey(correcting.name))?.id ??
              `used:${foodKey(correcting.name)}`,
            name: correcting.name,
            ...correcting.base,
          }}
          onClose={() => setCorrecting(null)}
          onSaved={({ name, ...base }) => tray.replace(correcting, { ...correcting, name, base })}
        />
      )}
      {composing && naming && (
        <SaveDishSheet
          savedId={composing.savedId}
          initialName={composing.name}
          initialMeal={composing.meal}
          foods={tray.foods}
          onClose={() => setNaming(false)}
          onSaved={stopComposing}
        />
      )}
      {leaving && (
        <ConfirmDialog
          title="Abandonner ce repas ?"
          message={
            composing?.savedId
              ? "Tes changements ne seront pas gardés. Le repas reste comme avant."
              : "Ce que tu as mis dans la boîte ne sera pas gardé."
          }
          confirmLabel="Abandonner"
          cancelLabel="Continuer"
          onCancel={() => setLeaving(false)}
          onConfirm={stopComposing}
        />
      )}
    </>
  );
}
