// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  journal: undefined as unknown[] | undefined,
  habits: undefined as unknown[] | undefined,
}));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => "2026-12-30" }));
vi.mock("@/hooks/useNutritionData", () => ({ useNutritionPeriod: () => ({ data: h.journal }) }));
vi.mock("@/hooks/useNutritionHabits", () => ({
  useNutritionHabitsHistory: () => ({ data: h.habits }),
}));
vi.mock("@/hooks/useNutritionDayClosures", () => ({ useClosedNutritionDates: () => new Set() }));

import { DAY_COMPLETING_MEALS } from "@/lib/nutrition/dayCompletion";
import { PlateHistory } from "./PlateHistory";

const [LUNCH, DINNER] = DAY_COMPLETING_MEALS;
const GOALS = { calories: 1800, proteins: 150, carbs: null, fats: null };
const row = (date: string, meal: string, name: string, calories: number, grams: number) => ({
  date: `2026-12-${date}`,
  meal,
  name,
  calories,
  proteins: 30,
  carbs: 20,
  fats: 5,
  consumed_quantity: grams,
  consumed_unit: "g",
  consumed_grams_per_unit: null,
});
const MONTH = [
  row("28", LUNCH, "Riz blanc, cru", 900, 500),
  row("28", DINNER, "Blanc de poulet cru", 700, 600),
  row("29", LUNCH, "Blanc de poulet cru", 500, 400),
  row("29", "gouter", "Peanut butter Crunchy", 950, 150),
];

let root: Root;
const onOpenDay = vi.fn();
beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  h.journal = MONTH;
  h.habits = undefined;
  onOpenDay.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});
const render = () =>
  act(() => root.render(<PlateHistory goals={GOALS} onOpenDay={onOpenDay} onClose={() => {}} />));
const text = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(label),
  )!;
const click = (label: string) =>
  act(() => button(label).dispatchEvent(new MouseEvent("click", { bubbles: true })));

it("le panier, d'où viennent les calories, et l'aliment qui pèse", () => {
  render();
  const basket = document.querySelector('[aria-label="Ce que tu manges le plus"]');
  expect([...basket!.children].map((li) => li.textContent)).toEqual([
    "1 kg de poulet",
    "500 g de riz",
    "150 g de peanut butter",
  ]);
  expect(text()).toContain("150 g de peanut butter apportent plus de calories que 500 g de riz.");
});

it("la journée à finir s'ouvre d'un toucher, un rond aussi", () => {
  render();
  expect(text()).toContain("C'est le dîner qui manque");
  expect(text()).toContain("Ta seule journée à finir n'attend que lui.");
  click("Finir le 29 décembre");
  expect(onOpenDay).toHaveBeenLastCalledWith("2026-12-29");
  expect(button("29 décembre").getAttribute("aria-label")).toBe(
    "29 décembre : 1 450 kcal, à finir".replace("1 450", (1450).toLocaleString("fr-FR")),
  );
  click("3 décembre : vide");
  expect(onOpenDay).toHaveBeenLastCalledWith("2026-12-03");
});

it("la moyenne suit ce qu'on regarde, sur les seules journées complètes", () => {
  render();
  const month = () =>
    document.querySelector('[aria-label="Jour par jour"]')!.textContent!.replace(/\s+/g, " ");
  expect(month()).toContain("1 complète");
  expect(month()).toContain("sur 1 journée complète");
  expect(month()).toMatch(/1 600 kcal de calories$/);
  click("Protéines");
  expect(month()).toMatch(/60 g de protéines$/);
  click("Glucides"); // sans objectif
  expect(month()).toContain("ta plus grosse journée");
});

it("les habitudes déjà lues s'affichent sans attendre ; rien de lu : un squelette, pas un mois vide", () => {
  h.journal = undefined;
  h.habits = [...MONTH, { ...MONTH[0], date: "2026-10-01" }];
  render();
  expect(text()).toContain("500 g de riz"); // octobre est hors période
  h.habits = undefined;
  render();
  expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
  expect(text()).not.toContain("Rien de noté");
});

it("rien de noté : il le dit, et ne propose rien à finir", () => {
  h.journal = [];
  render();
  expect(text()).toContain("Rien de noté ces 30 derniers jours");
  expect(document.querySelector('[aria-label="Journées à finir"]')).toBeNull();
});
