// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { NutritionHistoryRow } from "@/lib/nutrition/habits";
import { addDaysYMD, localDateYMD } from "@/lib/dates";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const holder = vi.hoisted(() => ({
  history: [] as unknown[],
  saved: [] as unknown[],
  create: vi.fn(),
  update: vi.fn(),
}));
const idle = vi.hoisted(() => () => ({ mutate: () => {}, isPending: false }));
vi.mock("@/hooks/useNutritionHabits", () => ({
  useNutritionHabitsHistory: () => ({ data: holder.history, isLoading: false }),
  useTypicalGrams: () => new Map(),
}));
vi.mock("@/hooks/use-saved-meals", () => ({
  useSavedMeals: () => ({ data: holder.saved }),
  useCreateSavedMeal: () => ({ mutate: holder.create, isPending: false }),
  useUpdateSavedMeal: () => ({ mutate: holder.update, isPending: false }),
  useDuplicateSavedMeal: idle,
  useDeleteSavedMeal: idle,
}));
vi.mock("@/hooks/useCustomFoods", () => ({ useCustomFoods: () => ({ data: [] }) }));
vi.mock("@/hooks/use-nutrition-favorites", () => ({
  useNutritionFavorites: () => ({ data: [] }),
  useAddFavorite: idle,
  useDeleteFavorite: idle,
}));
vi.mock("@/components/fitness/EditFoodSheet", () => ({ EditFoodSheet: () => null }));
vi.mock("./CreateFoodSheet", () => ({ CreateFoodSheet: () => null }));
vi.mock("./FoodSearch", () => ({ FoodSearch: () => null }));

import { FridgeScreen } from "./FridgeScreen";

const row = (ago: number, name: string, grams: number, proteins: number): NutritionHistoryRow => ({
  date: addDaysYMD(localDateYMD(), -ago),
  meal: "dejeuner",
  name,
  created_at: `2026-01-0${ago}T12:00:00Z`,
  calories: grams,
  proteins: (proteins * grams) / 100,
  carbs: 0,
  fats: 0,
  base_calories: 100,
  base_proteins: proteins,
  base_carbs: 0,
  base_fats: 0,
  serving_count: 1,
  consumed_quantity: grams,
  consumed_unit: "g",
  consumed_grams_per_unit: null,
});
const plate = (ago: number, vegetable: string) => [
  row(ago, "Poulet", 200, 25),
  row(ago, "Riz", 60, 8),
  row(ago, vegetable, 100, 1),
];

let root: Root;
let host: HTMLElement;
const onNote = vi.fn();
beforeEach(() => {
  holder.saved = [
    {
      id: "glace",
      name: "Ma glace",
      meal: "gouter",
      saved_meal_items: [
        { ...row(1, "Skyr", 100, 10), food_id: "catalogue-1" },
        { ...row(1, "Skyr", 50, 10), food_id: "catalogue-1" },
      ],
    },
  ];
  holder.history = [
    ...plate(1, "Carottes"),
    ...plate(2, "Carottes"),
    ...plate(3, "Edamame"),
    ...plate(4, "Edamame"),
    ...plate(5, "Carottes"),
    row(5, "Oeuf", 100, 12),
    ...plate(6, "Carottes"),
    row(6, "Oeuf", 100, 12),
  ];
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() =>
    root.render(
      <FridgeScreen
        initialMeal="diner"
        loggedMeals={new Set()}
        left={{ calories: 900, proteins: 40 }}
        pending={false}
        onNote={onNote}
        onOtherWay={() => {}}
        onClose={() => {}}
      />,
    ),
  );
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});
const button = (start: string) => {
  const found = [...document.querySelectorAll("button")].find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(start),
  );
  if (!found) throw new Error(`Bouton introuvable : ${start}`);
  return found;
};
const tap = (start: string) =>
  act(() => {
    button(start).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
const box = (name: string) => {
  const found = [...document.querySelectorAll("button")].find((b) =>
    b.getAttribute("aria-label")?.includes(`, ${name} :`),
  )!;
  return () => act(() => found.dispatchEvent(new MouseEvent("click", { bubbles: true })) as never);
};
const noted = () => {
  tap("Noter");
  const [meal, entries] = onNote.mock.calls[0];
  return [meal, entries.map((e: { name: string }) => e.name).sort()];
};

describe("FridgeScreen", () => {
  it("ouvert depuis le dîner, une boîte de midi se note au dîner", () => {
    box("Carottes")();
    expect(noted()).toEqual(["diner", ["Carottes", "Poulet", "Riz"]]);
  });

  it("une autre boîte remplace la première, sans doubler la base ni perdre un aliment ajouté", () => {
    box("Carottes")();
    box("Edamame")();
    expect(noted()[1]).toEqual(["Edamame", "Poulet", "Riz"]);
  });

  it("une boîte contenue dans une autre ne s'allume pas avec elle", () => {
    box("Carottes, œufs")();
    const lit = [...document.querySelectorAll('section[aria-label^="Tes boîtes"] button')].filter(
      (b) => b.getAttribute("aria-pressed") === "true",
    );
    expect(lit).toHaveLength(1);
  });

  it("un aliment se sort et se range d'un toucher", () => {
    tap("Poulet, 200 g");
    expect(button("Poulet, 200 g").getAttribute("aria-pressed")).toBe("true");
    expect(document.body.textContent).toContain("objectif atteint");
    tap("Poulet, 200 g");
    expect(button("Poulet, 200 g").getAttribute("aria-pressed")).toBe("false");
  });

  it("garder le doigt ouvre la quantité, sans rien sortir", () => {
    act(() => {
      button("Riz, 60 g").dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
      );
    });
    expect(document.querySelector('[aria-label="Poids en grammes"]')).not.toBeNull();
    expect(button("Riz, 60 g").getAttribute("aria-pressed")).toBe("false");
  });

  const menu = (start: string) =>
    act(() => {
      button(start).dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
      );
    });
  const submit = () =>
    act(() => {
      document
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

  it("composer part de ce qui est sorti, enregistre le repas et n'écrit rien au journal", () => {
    tap("Poulet, 200 g");
    tap("Composer un repas");
    tap("Riz, 60 g");
    tap("Enregistrer le repas");
    submit();
    const [dish, { onSuccess }] = holder.create.mock.calls[0];
    expect(dish).toMatchObject({ name: "Poulet, riz", meal: "diner" });
    expect(dish.items.map((i: { name: string }) => i.name)).toEqual(["Poulet", "Riz"]);
    act(() => onSuccess());
    // Le plateau d'avant revient, prêt à noter.
    expect(noted()).toEqual(["diner", ["Poulet"]]);
    expect(onNote).toHaveBeenCalledTimes(1);
  });

  it("modifier reprend le repas, son nom et son moment, sans perdre ses quantités", () => {
    menu("Ma glace");
    tap("Modifier");
    tap("Carottes, 100 g");
    tap("Enregistrer le repas");
    submit();
    const [dish] = holder.update.mock.calls[0];
    expect(dish).toMatchObject({ id: "glace", name: "Ma glace", meal: "gouter" });
    expect(
      dish.items.map((i: Record<string, unknown>) => [i.name, i.consumed_quantity, i.food_id]),
    ).toEqual([
      ["Skyr", 150, "catalogue-1"],
      ["Carottes", 100, null],
    ]);
  });

  it("revenir en arrière demande confirmation seulement si le repas a changé", () => {
    tap("Composer un repas");
    tap("Retour");
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(button("Photo")).toBeTruthy();
    tap("Composer un repas");
    tap("Riz, 60 g");
    tap("Retour");
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();
    tap("Abandonner");
    expect(button("Riz, 60 g").getAttribute("aria-pressed")).toBe("false");
    expect(holder.create).not.toHaveBeenCalled();
  });
});
