import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import { ChevronLeft, ChevronRight, List, Loader2, Plus, X } from "lucide-react";
import { RecipeImportSheet } from "@/components/fitness/RecipeImportSheet";
import { RecipeVariantsSheet } from "@/components/fitness/RecipeVariantsSheet";
import { Portal } from "@/components/Portal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { MAIN_BUTTON, SOFT_BUTTON } from "@/components/shared/noteStyles";
import { useAuth } from "@/hooks/use-auth";
import type { MealEntry } from "@/hooks/useAddMealEntries";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useCollectionMembers, useCollections } from "@/hooks/useCollections";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useNutritionHabitsHistory } from "@/hooks/useNutritionHabits";
import { useDeleteRecipe, useDuplicateRecipe, useNotebook } from "@/hooks/useRecipes";
import { dayMonth } from "@/lib/fitness/pilot";
import { vibrate } from "@/lib/haptics";
import { readLastKnown, writeLastKnown } from "@/lib/lastKnown";
import { atMeal, detectMealFromHour, type MealSlug } from "@/lib/nutrition/meals";
import {
  notebookPages,
  recentFoods,
  recipeEntry,
  recipeTitle,
  SECTIONS,
  type SectionId,
} from "@/lib/nutrition/notebook";
import { cn } from "@/lib/utils";
import { EditRecipeSheet } from "./EditRecipeSheet";
import { LabelsSheet } from "./LabelsSheet";
import { LogRecipeSheet } from "./LogRecipeSheet";
import { NotebookIndex } from "./NotebookIndex";
import { OriginSheet } from "./OriginSheet";
import { ReanalysisSheet } from "./ReanalysisSheet";
import { RecipeMenu, type RecipeAction } from "./RecipeMenu";
import { RecipePage } from "./RecipePage";

const NO_MEMBERS: ReadonlyMap<string, readonly string[]> = new Map();
/** La page où il s'est arrêté, gardée sur l'appareil. `null` : le sommaire. */
const LAST_PAGE = "notebookPage";
/** Un geste plus court est une hésitation. */
const SWIPE = 60;

const TURN = { duration: 0.5, ease: [0.4, 0.1, 0.25, 1], zIndex: { duration: 0 } } as const;
/** En avançant, la page du dessus se tourne et découvre la suivante ; en reculant, la précédente revient se poser. */
const PAGE: Variants = {
  hidden: (forward: boolean) => ({ rotateY: forward ? 0 : -105, zIndex: forward ? 0 : 2 }),
  flat: { rotateY: 0, zIndex: 1, transition: TURN },
  turned: (forward: boolean) =>
    forward
      ? { rotateY: -105, zIndex: 2, transition: TURN }
      : { opacity: 0, zIndex: 0, transition: { duration: 0.01, delay: TURN.duration } },
};

/**
 * « Ton carnet » (choix de Nathan sur trois maquettes, 30/12/2026) : une recette par page, des onglets sur la tranche,
 * et « Je l'ai faite » qui la note au repas du moment.
 */
export function RecipeNotebook({
  date,
  openOn = null,
  pending,
  onNote,
  onClose,
}: {
  /** Le jour ouvert dans Nutrition, où la recette se note. */
  date: string;
  /** La recette qui vient d'être importée. */
  openOn?: string | null;
  pending: boolean;
  onNote: (meal: MealSlug, entries: MealEntry[]) => void;
  onClose: () => void;
}) {
  useBodyScrollLock();
  const userId = useAuth().user?.id ?? null;
  const today = useLocalToday();
  const { data: recipes } = useNotebook();
  const { data: collections = [] } = useCollections();
  const { data: members = NO_MEMBERS } = useCollectionMembers();
  const { data: history } = useNutritionHabitsHistory();
  const duplicate = useDuplicateRecipe();
  const remove = useDeleteRecipe();

  const pages = useMemo(() => notebookPages(recipes ?? []), [recipes]);
  const eatenLately = useMemo(() => recentFoods(history ?? [], today), [history, today]);

  const [spot, setSpot] = useState<{ id: string | null | undefined; forward: boolean }>(() => ({
    id: openOn ?? readLastKnown<string | null>(userId, LAST_PAGE)?.data,
    forward: true,
  }));
  /** Une recette tout juste créée : sa page s'ouvre dès qu'elle est dans le carnet. */
  const [arriving, setArriving] = useState<string | null>(null);
  const [panel, setPanel] = useState<"menu" | "log" | RecipeAction | null>(null);
  const [importing, setImporting] = useState(false);
  const [parts, setParts] = useState(1);
  const [meal, setMeal] = useState<MealSlug>(detectMealFromHour);

  // Le sommaire est la page 0. Une page inconnue (première visite, recette supprimée ailleurs) ouvre la première.
  const position =
    spot.id === null || pages.length === 0
      ? 0
      : pages.findIndex(({ recipe }) => recipe.id === spot.id) + 1 || 1;
  const page = pages[position - 1];
  const pageId = page?.recipe.id;
  // Ouvert sans marque-page, il se pose sur la recette montrée : elle peut changer d'onglet, on la suit.
  useEffect(() => {
    if (pageId) setSpot((now) => (now.id === pageId ? now : { ...now, id: pageId }));
  }, [pageId]);

  const goTo = (next: number) => {
    const target = Math.min(Math.max(next, 0), pages.length);
    if (target === position) return;
    vibrate(10);
    const id = pages[target - 1]?.recipe.id ?? null;
    setSpot({ id, forward: target > position });
    setParts(1);
    if (userId) writeLastKnown(userId, LAST_PAGE, id);
  };
  const openRecipe = (id: string) => goTo(pages.findIndex(({ recipe }) => recipe.id === id) + 1);
  const openSection = (section: SectionId) =>
    goTo(pages.findIndex((candidate) => candidate.section === section) + 1);

  useEffect(() => {
    if (!arriving || !pages.some(({ recipe }) => recipe.id === arriving)) return;
    setArriving(null);
    openRecipe(arriving);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seule l'arrivée de la recette compte
  }, [arriving, pages]);

  const closePanel = () => setPanel(null);
  const choose = (action: RecipeAction) => {
    if (action !== "duplicate") return setPanel(action);
    closePanel();
    if (page) duplicate.mutate(page.recipe.id, { onSuccess: setArriving });
  };
  const note = () => {
    if (page) onNote(meal, [recipeEntry(page.recipe, parts)]);
  };

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ton carnet"
        className="fixed inset-0 z-40 bg-background animate-in fade-in duration-200"
        // Un clic traverse les portails React : il ne doit jamais agir sur l'écran du dessous.
        onClick={(event) => event.stopPropagation()}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[500px] bg-gradient-glow opacity-60"
        />
        <div
          className="relative mx-auto flex h-full w-full max-w-[430px] flex-col"
          style={{
            paddingTop: "max(1rem, calc(env(safe-area-inset-top) + 0.375rem))",
            paddingBottom: "max(1.25rem, calc(env(safe-area-inset-bottom) + 0.25rem))",
          }}
        >
          <header className="flex shrink-0 items-center justify-between px-4">
            <RoundButton label="Fermer" onClick={onClose}>
              <X aria-hidden className="h-5 w-5" />
            </RoundButton>
            <div className="text-center">
              <h1 className="font-card text-[27px] font-extrabold leading-none">Ton carnet</h1>
              {date !== today && (
                <p className="mt-1 text-[12.5px] text-[#c3c3cf]">Pour le {dayMonth(date)}</p>
              )}
            </div>
            <RoundButton label="Ajouter une recette" onClick={() => setImporting(true)}>
              <Plus aria-hidden className="h-5 w-5" />
            </RoundButton>
          </header>

          <div
            aria-busy={!recipes}
            className="relative ml-3.5 mt-3.5 min-h-0 flex-1 [perspective:1500px]"
          >
            <nav
              aria-label="Onglets"
              className="absolute inset-y-4 right-0.5 flex w-9 flex-col gap-2"
            >
              <Tab label="Sommaire" isCurrent={position === 0} onClick={() => goTo(0)}>
                <List aria-hidden className="h-[18px] w-[18px]" />
              </Tab>
              {SECTIONS.filter(({ id }) => pages.some(({ section }) => section === id)).map(
                ({ id, title }) => (
                  <Tab
                    key={id}
                    label={title}
                    section={id}
                    isCurrent={page?.section === id}
                    onClick={() => openSection(id)}
                  >
                    {title}
                  </Tab>
                ),
              )}
            </nav>
            <div className="absolute inset-y-0 left-0 right-9 translate-x-[5px] translate-y-[5px] rounded-[10px_20px_20px_10px] bg-[#d9cfb6]" />
            <AnimatePresence initial={false} custom={spot.forward}>
              {recipes && (
                <motion.article
                  key={pageId ?? "sommaire"}
                  aria-label={page ? recipeTitle(page.recipe.name) : "Sommaire"}
                  custom={spot.forward}
                  variants={PAGE}
                  initial="hidden"
                  animate="flat"
                  exit="turned"
                  onPanEnd={(_, { offset }) => {
                    if (Math.abs(offset.x) < SWIPE || Math.abs(offset.x) < 1.5 * Math.abs(offset.y))
                      return;
                    goTo(position + (offset.x < 0 ? 1 : -1));
                  }}
                  className="notebook-page absolute inset-y-0 left-0 right-9 origin-left overflow-hidden [backface-visibility:hidden]"
                >
                  <div className="h-full touch-pan-y overflow-y-auto overflow-x-hidden overscroll-contain pb-16 pl-10 pr-4 pt-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {page ? (
                      <RecipePage
                        recipe={page.recipe}
                        eatenLately={eatenLately}
                        onMenu={() => setPanel("menu")}
                        onEdit={() => setPanel("edit")}
                      />
                    ) : (
                      <NotebookIndex
                        pages={pages}
                        collections={collections}
                        members={members}
                        onOpen={openRecipe}
                      />
                    )}
                  </div>
                  {pages.length > 0 && (
                    <PageFooter
                      position={position}
                      count={pages.length}
                      onTurn={(step) => goTo(position + step)}
                      onIndex={() => goTo(0)}
                    />
                  )}
                </motion.article>
              )}
            </AnimatePresence>
          </div>

          <div className="mt-5 flex shrink-0 gap-2.5 px-4">
            {page ? (
              <>
                <button
                  type="button"
                  aria-label={`${parts.toLocaleString("fr-FR")} part${parts > 1 ? "s" : ""}, changer la quantité ou le repas`}
                  onClick={() => setPanel("log")}
                  className={cn(SOFT_BUTTON, "h-[58px] w-[92px] rounded-[20px] text-[15.5px]")}
                >
                  {parts.toLocaleString("fr-FR")} part{parts > 1 ? "s" : ""}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={note}
                  className={cn(
                    MAIN_BUTTON,
                    "h-[58px] flex-1 rounded-[20px] font-card text-[21px] font-extrabold leading-none",
                  )}
                >
                  {pending ? (
                    <Loader2 aria-label="Un instant" className="h-6 w-6 animate-spin" />
                  ) : (
                    <span>
                      Je l'ai faite, <span className="whitespace-nowrap">noter {atMeal(meal)}</span>
                    </span>
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setImporting(true)}
                className={cn(SOFT_BUTTON, "h-[58px] w-full rounded-[20px] text-[15.5px]")}
              >
                Ajouter une recette
              </button>
            )}
          </div>
        </div>
      </div>

      {page && (
        <>
          <RecipeMenu
            open={panel === "menu"}
            title={recipeTitle(page.recipe.name)}
            hasVideo={!!page.recipe.source_url && !!page.recipe.source_kind}
            onChoose={choose}
            onClose={closePanel}
          />
          <LogRecipeSheet
            open={panel === "log"}
            recipe={page.recipe}
            parts={parts}
            meal={meal}
            action={`Noter ${atMeal(meal)}`}
            busy={pending}
            onParts={setParts}
            onMeal={setMeal}
            onLog={note}
            onClose={closePanel}
          />
          <EditRecipeSheet open={panel === "edit"} recipe={page.recipe} onClose={closePanel} />
          <LabelsSheet
            open={panel === "labels"}
            recipe={page.recipe}
            collections={collections}
            members={members}
            onClose={closePanel}
          />
          <OriginSheet open={panel === "origin"} recipe={page.recipe} onClose={closePanel} />
          <ReanalysisSheet
            open={panel === "reanalysis"}
            recipe={page.recipe}
            onClose={closePanel}
          />
          {panel === "variants" && (
            <RecipeVariantsSheet recipe={page.recipe} onClose={closePanel} />
          )}
          {panel === "delete" && (
            <ConfirmDialog
              title={`Supprimer « ${recipeTitle(page.recipe.name)} » ?`}
              message="Sa page disparaît du carnet. Les repas déjà notés ne changent pas."
              confirmLabel="Supprimer"
              pending={remove.isPending}
              onConfirm={() =>
                remove.mutate(page.recipe.id, {
                  onSuccess: () => {
                    closePanel();
                    goTo(0);
                  },
                })
              }
              onCancel={closePanel}
            />
          )}
        </>
      )}
      {importing && <RecipeImportSheet onSaved={setArriving} onClose={() => setImporting(false)} />}
    </Portal>
  );
}

function RoundButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.09] active:scale-95"
    >
      {children}
    </button>
  );
}

function Tab({
  label,
  section,
  isCurrent,
  onClick,
  children,
}: {
  label: string;
  section?: SectionId;
  isCurrent: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={isCurrent}
      data-section={section}
      onClick={onClick}
      className={cn(
        "notebook-tab flex items-center justify-center text-[13px] font-bold",
        section ? "max-h-[100px] flex-1" : "h-14",
      )}
    >
      {children}
    </button>
  );
}

function PageFooter({
  position,
  count,
  onTurn,
  onIndex,
}: {
  position: number;
  count: number;
  onTurn: (step: 1 | -1) => void;
  onIndex: () => void;
}) {
  const arrow = "flex h-11 w-11 items-center justify-center disabled:opacity-25";
  return (
    <div className="absolute bottom-0 left-8 right-0 flex items-center justify-between rounded-br-[20px] bg-[linear-gradient(#f8f2e400,#f8f2e4_45%)] px-1.5 pb-1 pt-4">
      <button
        type="button"
        aria-label="Page précédente"
        disabled={position === 0}
        onClick={() => onTurn(-1)}
        className={arrow}
      >
        <ChevronLeft aria-hidden className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={onIndex}
        className="h-11 px-3 text-[12.5px] font-semibold text-[#251c0d]/70"
      >
        {position === 0
          ? `${count} recette${count > 1 ? "s" : ""}`
          : `Page ${position} sur ${count}`}
      </button>
      <button
        type="button"
        aria-label="Page suivante"
        disabled={position === count}
        onClick={() => onTurn(1)}
        className={arrow}
      >
        <ChevronRight aria-hidden className="h-5 w-5" />
      </button>
    </div>
  );
}
