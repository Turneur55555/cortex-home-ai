// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { addDaysYMD } from "@/lib/dates";
import type { NutritionHistoryRow } from "@/lib/nutrition/habits";

/**
 * L'écran Nutrition assemblé : ce que chaque « + » écrit dans le journal, et avec quel repas s'ouvre
 * chaque façon de noter. Les calculs (habitudes, idées de dîner, aliment phare) sont testés à part et
 * tournent ici pour de vrai.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TODAY = "2026-12-23";
const holder = vi.hoisted(() => ({
  journal: [] as Array<Record<string, unknown>>,
  closed: new Set<string>(),
  addMeal: vi.fn(),
  opened: vi.fn(),
  closeDay: vi.fn(),
}));

const idle = vi.hoisted(() => () => ({ mutate: () => {}, isPending: false }));
vi.mock("@/hooks/use-fitness", () => ({
  useNutrition: (date: string) => ({
    data: holder.journal.filter((row) => row.date === date),
    isLoading: false,
  }),
  useNutritionGoals: () => ({
    data: { calories: 2000, proteins: 150, carbs: 200, fats: 60 },
    isLoading: false,
  }),
  useAddNutrition: idle,
  useCopyNutritionDay: idle,
  useCopyNutritionMeal: idle,
  useDeleteNutrition: idle,
  useDeleteNutritionMeal: idle,
  useUpdateNutrition: idle,
}));
vi.mock("@/hooks/useNutritionHabits", async () => {
  const { computeHabitualMeals } = await import("@/lib/nutrition/habits");
  const rows = () => holder.journal as unknown as NutritionHistoryRow[];
  return {
    useNutritionHabits: (date: string) => ({
      habitualMeals: computeHabitualMeals(rows(), { excludeDate: date }),
    }),
    useNutritionHabitsHistory: () => ({ data: rows() }),
  };
});
vi.mock("@/hooks/useAddMealEntries", () => ({
  useAddMealEntries: () => ({ addMeal: holder.addMeal, isPending: false }),
}));
vi.mock("@/hooks/useAutoSaveFrequentFoods", () => ({ useAutoSaveFrequentFoods: () => {} }));
vi.mock("@/hooks/use-saved-meals", () => ({ useCreateSavedMeal: idle }));
vi.mock("@/hooks/useNutritionDayClosures", () => ({
  useClosedNutritionDates: () => holder.closed,
  useSetNutritionDayClosed: () => ({ mutate: holder.closeDay, isPending: false }),
}));
vi.mock("@/hooks/useNutritionData", () => ({ useNutritionPeriod: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-supplements", () => ({
  useSupplements: () => ({ data: [], isLoading: false }),
  useToggleSupplementLog: idle,
}));
vi.mock("@tanstack/react-router", () => ({ Link: () => null, useNavigate: () => () => {} }));

/** Les feuilles d'ajout : elles disent seulement avec quel repas on les a ouvertes. */
const sheet = vi.hoisted(() => (name: string) => (props: { initialMeal?: string | null }) => {
  holder.opened(name, props.initialMeal ?? null);
  return null;
});
vi.mock("@/components/fitness/viewfinder/MealViewfinder", () => ({
  MealViewfinder: (props: { initialMeal?: string | null; startWith?: string }) =>
    sheet(props.startWith === "voice" ? "voix" : "viseur")(props),
}));
vi.mock("@/components/fitness/fridge/FridgeScreen", () => ({ FridgeScreen: sheet("aliments") }));
vi.mock("@/components/fitness/GoalsSheet", () => ({ GoalsSheet: sheet("objectifs") }));
vi.mock("@/components/fitness/NutritionAnalysisSheet", () => ({
  NutritionAnalysisSheet: sheet("analyse"),
}));
vi.mock("@/components/fitness/WeightEditModal", () => ({ WeightEditModal: sheet("poids") }));
vi.mock("@/components/fitness/RecipeImportSheet", () => ({ RecipeImportSheet: sheet("import") }));
vi.mock("@/components/fitness/notebook/RecipeNotebook", () => ({
  RecipeNotebook: sheet("carnet"),
}));

import { NutritionTab } from "./NutritionTab";

let id = 0;
const food = (date: string, meal: string, name: string, calories: number, proteins: number) => ({
  id: String(++id),
  date,
  meal,
  name,
  created_at: `${date}T12:00:00Z`,
  calories,
  proteins,
  carbs: 10,
  fats: 5,
  base_calories: null,
  serving_count: 1,
  consumed_quantity: null,
});

let root: Root;
let host: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T14:00:00`));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  holder.closed = new Set();
  // Une collation habituelle (whey, lait) et deux dîners récents, tous deux possibles ce soir.
  holder.journal = [1, 2, 3, 4].flatMap((ago) => {
    const date = addDaysYMD(TODAY, -ago);
    return [
      food(date, "collation", "Lait écrémé, UHT", 100, 10),
      food(date, "collation", "Whey", 120, 24),
    ];
  });
  holder.journal.push(
    food(addDaysYMD(TODAY, -6), "diner", "Saumon fumé", 300, 40),
    food(addDaysYMD(TODAY, -6), "diner", "Fromage blanc 0%", 150, 20),
    food(addDaysYMD(TODAY, -8), "diner", "Thon (boîte, eau)", 300, 36),
  );
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const render = (props: Parameters<typeof NutritionTab>[0] = {}) =>
  act(() => root.render(<NutritionTab {...props} />));
const find = (name: string) =>
  [...document.querySelectorAll("button")].find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(name),
  );
const tap = (name: string) => {
  const target = find(name);
  if (!target) throw new Error(`Bouton introuvable : ${name}`);
  act(() => {
    target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};
const gold = () =>
  [...document.querySelectorAll("button.bg-primary-bright")].map((b) =>
    b.getAttribute("aria-label"),
  );
const noteLunch = () =>
  holder.journal.push(food(TODAY, "dejeuner", "Blanc de poulet cru", 160, 35));

describe("NutritionTab — noter un repas", () => {
  it("le « + » d'un repas habituel note cette habitude, dans ce repas", () => {
    render();
    tap("Noter : Collation");
    const [date, meal, entries] = holder.addMeal.mock.calls[0];
    expect([date, meal]).toEqual([TODAY, "collation"]);
    expect(entries.map((e: { name: string }) => e.name).sort()).toEqual([
      "Lait écrémé, UHT",
      "Whey",
    ]);
  });

  it("le déjeuner noté, le dîner propose d'anciens dîners : le « + » note celui de la ligne", () => {
    render();
    expect(host.textContent).not.toContain("idées");
    noteLunch();
    render();
    expect(host.textContent).toContain("2 idées");
    expect(host.textContent).toContain("Saumon, fromage blanc");
    tap("Noter : Dîner");
    const [date, meal, entries] = holder.addMeal.mock.calls[0];
    expect([date, meal]).toEqual([TODAY, "diner"]);
    expect(entries.map((e: { name: string }) => e.name)).toEqual([
      "Saumon fumé",
      "Fromage blanc 0%",
    ]);
  });

  it("toucher la ligne du dîner ouvre le choix, sans rien noter", () => {
    noteLunch();
    render();
    tap("Dîner");
    expect(holder.addMeal).not.toHaveBeenCalled();
    tap("Noter : Thon");
    expect(holder.addMeal.mock.calls[0][2]).toHaveLength(1);
  });

  it("un repas sans habitude ouvre le frigo sur ce repas", () => {
    render();
    tap("Ajouter un aliment : Goûter");
    expect(holder.opened).toHaveBeenLastCalledWith("aliments", "gouter");
    expect(holder.addMeal).not.toHaveBeenCalled();
  });

  it("un seul « + » doré, sur le repas qui suit le dernier noté ; aucun une fois bouclée", () => {
    render();
    expect(gold()).toEqual(["Ajouter un aliment : Petit-déjeuner"]);
    noteLunch();
    render();
    expect(gold()).toEqual(["Ajouter un aliment : Goûter"]);
    holder.closed = new Set([TODAY]);
    render();
    expect(gold()).toEqual([]);
  });

  it("l'habitude qui dépasse les calories restantes : « + » gris, qui la note quand même", () => {
    holder.journal.push(food(TODAY, "diner", "Pizza", 1700, 60));
    render();
    expect(gold()).toEqual(["Noter : Collation"]);
    holder.journal.push(food(TODAY, "diner", "Glace", 200, 4));
    render();
    expect(gold()).toEqual([]);
    tap("Noter : Collation");
    expect(holder.addMeal.mock.calls[0][1]).toBe("collation");
  });
});

describe("NutritionTab — Photo, Dicter, Chercher", () => {
  it("aujourd'hui, le repas se devine à l'heure", () => {
    render();
    tap("Photo");
    expect(holder.opened).toHaveBeenLastCalledWith("viseur", null);
  });

  it("un jour passé, c'est le repas qui manque", () => {
    holder.journal.push(food("2026-12-22", "dejeuner", "Riz blanc, cru", 180, 4));
    holder.journal.push(food("2026-12-22", "gouter", "Kiwi", 60, 1));
    render({ initialDate: "2026-12-22" });
    tap("Dicter : Dîner");
    expect(holder.opened).toHaveBeenLastCalledWith("voix", "diner");
  });

  it("depuis un repas ouvert, c'est ce repas", () => {
    render();
    tap("Collation");
    expect(host.textContent).toContain("D'habitude, tu prends :");
    tap("Chercher : Collation");
    expect(holder.opened).toHaveBeenLastCalledWith("aliments", "collation");
  });

  it("« Dîner d'hier », depuis l'Accueil : la photo s'ouvre d'office sur le dîner", () => {
    render({ initialDate: "2026-12-22", initialPhoto: true });
    expect(holder.opened).toHaveBeenCalledWith("viseur", "diner");
  });
});

describe("NutritionTab — un jour futur", () => {
  it("rien ne se propose d'office, tout peut se noter", () => {
    render({ initialDate: "2026-12-24" });
    expect(host.textContent?.match(/Rien de noté/g)).toHaveLength(5);
    expect(find("Noter")).toBeUndefined();
    tap("Ajouter un aliment : Dîner");
    expect(holder.opened).toHaveBeenLastCalledWith("aliments", "diner");
  });
});

describe("NutritionTab — finir une journée depuis l'historique", () => {
  const PAST = addDaysYMD(TODAY, -5); // vendredi 18 décembre
  const inSheet = (name: string, title = "Vendredi 18") =>
    [...document.querySelectorAll(`[aria-label="${title}"] button`)].find((b) =>
      (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(name),
    );
  const tapIn = (name: string, title?: string) =>
    act(() => inSheet(name, title)!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  const text = () => document.body.textContent ?? "";

  beforeEach(() => {
    holder.journal.push(food(PAST, "dejeuner", "Blanc de poulet cru", 160, 35));
    render();
    tap("Outils nutrition");
    tap("Dans ton assiette");
    tap("18 décembre");
  });

  it("aujourd'hui rappelle les journées à finir, et y mène", () => {
    tapIn("Fermer");
    tapIn("Fermer", "Dans ton assiette");
    expect(find("7")?.textContent).toContain("Journées à finir");
    tap("7");
    expect(document.querySelector('[role="dialog"][aria-label="Dans ton assiette"]')).toBeTruthy();
  });

  it("un ancien dîner se note à la date ouverte, pas à celle d'aujourd'hui", () => {
    expect(text()).toContain("Il manque le dîner");
    expect(text()).toContain("une journée devinée fausse tes moyennes");
    tapIn("Noter : Saumon");
    expect(holder.addMeal.mock.calls[0].slice(0, 2)).toEqual([PAST, "diner"]);
  });

  it("« rien d'autre ce jour-là » la boucle telle quelle", () => {
    tapIn("Je n'ai rien mangé d'autre");
    expect(holder.closeDay.mock.calls[0][0]).toEqual({ date: PAST, closed: true });
  });

  it("la photo s'ouvre sur le repas qui manque", () => {
    tapIn("Photo");
    expect(holder.opened).toHaveBeenLastCalledWith("viseur", "diner");
  });

  it("finie, elle mène à la suivante ; fermer l'historique ramène à aujourd'hui", () => {
    holder.journal.push(food(PAST, "diner", "Thon", 300, 36));
    render();
    expect(text()).toContain("Journée complète");
    expect(inSheet("Finir le 22 déc.")).toBeTruthy(); // la plus récente de celles qui restent

    tapIn("Fermer");
    tapIn("Fermer", "Dans ton assiette");
    expect(document.querySelector('[role="dialog"][aria-label="Dans ton assiette"]')).toBeNull();
    expect(host.querySelector("h1")?.textContent).toBe("Mercredi 23 déc.");
  });

  it("« Ouvrir la journée » quitte l'historique sur ce jour", () => {
    tapIn("Ouvrir la journée");
    expect(document.querySelector('[role="dialog"][aria-label="Dans ton assiette"]')).toBeNull();
    expect(host.querySelector("h1")?.textContent).toBe("Ven. 18 déc.");
  });
});
