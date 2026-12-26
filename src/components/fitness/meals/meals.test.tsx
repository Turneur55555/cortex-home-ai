// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { JournalEntry } from "@/hooks/useNutritionData";
import { FOOD_FAMILIES } from "@/lib/nutrition/foodFamilies";
import type { DayMeal } from "./dayMeal";
import { FoodItem } from "./FoodItem";
import { LoggedMeal, type FoodActions, type MealActions } from "./MealDetail";
import { MealsCard } from "./MealsCard";
import { RemainingCard } from "./RemainingCard";

/**
 * Ce que l'écran Nutrition montre et ce que ses gestes déclenchent. Le choix de l'aliment phare, des
 * noms et du prochain repas est testé à part (`lib/nutrition/foodFamilies`, `mealFoods`).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  // Radix mesure le menu, jsdom ne sait pas mesurer.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const show = (ui: ReactNode) => act(() => root.render(ui));
const text = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
const buttons = () => [...document.querySelectorAll("button")];
/** Le bouton dont le nom accessible (étiquette, sinon texte) commence par `name`. */
const button = (name: string) => {
  const found = buttons().find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(name),
  );
  if (!found) throw new Error(`Bouton introuvable : ${name}`);
  return found;
};
const press = (target: Element) =>
  act(() => target.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const tap = (name: string) => press(button(name));
/** Une entrée du menu ouvert. */
const choose = (name: string) =>
  press([...document.querySelectorAll('[role="menuitem"]')].find((b) => b.textContent === name)!);

const entry = (id: string, name: string, calories: number, proteins: number): JournalEntry =>
  ({
    id,
    name,
    meal: "dejeuner",
    calories,
    proteins,
    carbs: 10,
    fats: 2,
    consumed_quantity: 150,
    consumed_unit: "g",
    consumed_grams_per_unit: null,
  }) as JournalEntry;

const CHICKEN = entry("1", "Blanc de poulet cru", 161, 35.1);
const KIWI = entry("2", "Kiwi", 76, 1.4);

const drawingShown = () => host.querySelector("img")?.getAttribute("src");
const drawingOf = (drawing: Parameters<typeof FoodItem>[0]["drawing"]) => {
  show(<FoodItem drawing={drawing} size={44} />);
  return drawingShown();
};

describe("FoodItem — un dessin par famille d'aliments", () => {
  it("aucune famille sans dessin, aucun dessin en double, tous inclus dans le paquet", () => {
    const drawings = [...FOOD_FAMILIES, "complement" as const].map(drawingOf);
    expect(drawings.filter((src) => !src?.startsWith("data:image/svg+xml"))).toEqual([]);
    expect(new Set(drawings).size).toBe(drawings.length);
  });
});

describe("MealsCard — les repas du jour", () => {
  const meal = (over: Partial<DayMeal>): DayMeal => ({
    key: "dejeuner",
    slug: "dejeuner",
    label: "Déjeuner",
    entries: [],
    offer: [],
    ideas: 0,
    ...over,
  });
  const LUNCH = meal({ entries: [CHICKEN, KIWI] });
  const DINNER = meal({ key: "diner", slug: "diner", label: "Dîner", offer: [CHICKEN], ideas: 3 });
  const SNACK = meal({ key: "collation", slug: "collation", label: "Collation", offer: [KIWI] });
  const onOpen = vi.fn();
  const onAdd = vi.fn();
  const render = (over: Partial<Parameters<typeof MealsCard>[0]> = {}) =>
    show(
      <MealsCard
        meals={[LUNCH, DINNER, SNACK]}
        loading={false}
        next="diner"
        opened={null}
        adding={false}
        onOpen={onOpen}
        onAdd={onAdd}
        detailOf={(shown) => <p>Détail {shown.label}</p>}
        {...over}
      >
        {null}
      </MealsCard>,
    );
  beforeEach(() => {
    onOpen.mockClear();
    onAdd.mockClear();
  });

  it("un seul « + » doré, celui du prochain repas ; un repas noté n'en a plus", () => {
    render();
    const adds = buttons().filter((b) => b.getAttribute("aria-label")?.startsWith("Noter"));
    expect(adds.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Noter : Dîner",
      "Noter : Collation",
    ]);
    expect(adds.map((b) => b.className.includes("bg-primary-bright"))).toEqual([true, false]);
  });

  it("le « + » note le repas, la ligne l'ouvre : jamais l'un pour l'autre", () => {
    render();
    tap("Noter : Dîner");
    expect(onAdd).toHaveBeenCalledWith(DINNER);
    expect(onOpen).not.toHaveBeenCalled();
    tap("Déjeuner");
    expect(onOpen).toHaveBeenCalledWith(LUNCH);
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("un repas ouvert montre son détail ; un dîner à choisir ouvre une feuille, pas la ligne", () => {
    render({ opened: "dejeuner" });
    expect(text()).toContain("Détail Déjeuner");
    expect(button("Déjeuner").getAttribute("aria-expanded")).toBe("true");
    render({ opened: "diner" });
    expect(text()).not.toContain("Détail Dîner");
    expect(text()).toContain("3 idées");
    expect(button("Dîner").hasAttribute("aria-expanded")).toBe(false);
  });

  it("rien de noté ni d'habituel : une assiette neutre, et le « + » propose de chercher", () => {
    const plate = drawingOf("autre");
    render({ meals: [meal({})], next: "dejeuner" });
    expect(text()).toContain("Rien de noté");
    expect(drawingShown()).toBe(plate);
    expect(button("Ajouter un aliment : Déjeuner")).toBeTruthy();
  });

  it("pendant un ajout, aucun « + » ne répond : pas de double saisie", () => {
    render({ adding: true });
    tap("Noter : Dîner");
    expect(onAdd).not.toHaveBeenCalled();
  });
});

describe("LoggedMeal — le repas noté, ouvert", () => {
  const foodActions = {
    busy: false,
    onEdit: vi.fn(),
    onRepeat: vi.fn(),
    onMove: vi.fn(),
    onDelete: vi.fn(),
  } satisfies FoodActions;
  const onSave = vi.fn();
  const mealActions: MealActions = {
    onAddFood: vi.fn(),
    onCopyYesterday: vi.fn(),
    onDelete: vi.fn(),
    saving: false,
    onSave,
  };
  beforeEach(() => {
    vi.clearAllMocks();
    show(
      <LoggedMeal
        label="Déjeuner"
        entries={[CHICKEN, KIWI]}
        foodActions={foodActions}
        mealActions={mealActions}
      />,
    );
  });

  it("nom court, poids et nom du journal ; le nom n'est pas répété s'il n'apprend rien", () => {
    expect(text()).toContain("Poulet150 g · Blanc de poulet cru161kcal35 g");
    expect(text()).toContain("Kiwi150 g76kcal1 g");
  });

  it("contour doré : seulement l'aliment qui apporte au moins 10 g de protéines", () => {
    const slots = [...host.querySelectorAll("li img")].map((img) => img.parentElement!.className);
    expect(slots.map((name) => name.includes("border-primary-bright"))).toEqual([true, false]);
  });

  it("toucher l'aliment modifie sa quantité", () => {
    tap("Poulet");
    expect(foodActions.onEdit).toHaveBeenCalledWith(CHICKEN);
  });

  it("toucher le menu ne touche pas la ligne en dessous", () => {
    tap("Actions : Kiwi");
    choose("Goûter");
    expect(foodActions.onMove).toHaveBeenCalledWith(KIWI, "gouter");
    tap("Actions : Kiwi");
    choose("Supprimer");
    expect(foodActions.onDelete).toHaveBeenCalledWith(KIWI);
    expect(foodActions.onEdit).not.toHaveBeenCalled();
  });

  it("un aliment ne se déplace pas vers le repas où il est déjà", () => {
    tap("Actions : Kiwi");
    const targets = [...document.querySelectorAll('[role="menu"] .grid button')];
    expect(targets.map((b) => b.textContent)).toEqual([
      "Petit-déjeuner",
      "Goûter",
      "Dîner",
      "Collation",
    ]);
  });

  it("enregistrer comme modèle : le nom du repas par défaut", () => {
    tap("Actions du repas : Déjeuner");
    choose("Enregistrer comme modèle");
    act(() => {
      host
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(onSave).toHaveBeenCalledWith("Déjeuner", expect.any(Function));
    act(() => onSave.mock.calls[0][1]());
    expect(host.querySelector("form")).toBeNull();
  });
});

describe("RemainingCard — ce qu'il reste à manger", () => {
  const GOALS = { calories: 2000, proteins: 150, carbs: 200, fats: 60 };
  const eaten = (calories: number, proteins: number) => ({
    calories,
    proteins,
    carbs: 80,
    fats: 25,
  });
  const render = (over: Partial<Parameters<typeof RemainingCard>[0]> = {}) =>
    show(
      <RemainingCard
        eaten={eaten(1200, 90)}
        goals={GOALS}
        loading={false}
        isPast={false}
        onSetGoals={() => {}}
        {...over}
      />,
    );

  it("les protéines d'abord, puis les calories", () => {
    render();
    expect(text()).toMatch(/^Il te reste60gde protéines90 sur 150 g800kcalà manger1 200 sur 2 000/);
    expect(text()).toContain("120 g de glucides");
  });

  it("calories dépassées : combien de trop, en rouge", () => {
    render({ eaten: eaten(2092, 90) });
    expect(text()).toContain("92kcalde trop");
    expect(host.querySelector(".text-destructive")?.textContent).toBe("92kcal");
  });

  it("objectif de protéines atteint : il le dit, sans chiffre négatif", () => {
    render({ eaten: eaten(1700, 184) });
    expect(text()).toContain("0gde protéinesatteint, 184 g mangés");
  });

  it("un jour passé se raconte au passé", () => {
    render({ isPast: true });
    expect(text()).toContain("Il te restait");
  });

  it("sans objectif : ce qui est déjà mangé, et de quoi en définir un", () => {
    const onSetGoals = vi.fn();
    render({ goals: null, onSetGoals });
    expect(text()).toContain("1 200 kcal");
    tap("Définir un objectif");
    expect(onSetGoals).toHaveBeenCalledOnce();
    render({ goals: null, loading: true });
    expect(text()).not.toContain("Définir");
  });
});
