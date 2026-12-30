// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecipeWithMacros } from "@/hooks/useRecipes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  recipes: [] as unknown[],
  members: new Map<string, string[]>(),
  update: vi.fn(),
  remove: vi.fn(),
  reanalyzed: undefined as unknown,
  importedId: "",
}));
const mutation = (mutate: unknown = vi.fn()) => ({ mutate, isPending: false });
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/hooks/useRecipes", () => ({
  useNotebook: () => ({ data: h.recipes }),
  useUpdateRecipe: () => mutation(h.update),
  useDeleteRecipe: () => mutation(h.remove),
  useDuplicateRecipe: () => mutation(),
  useReanalyzeRecipe: () => ({ ...mutation(), data: h.reanalyzed }),
  useTagRecipe: () => mutation(),
  useToggleRecipeFavorite: () => mutation(),
}));
vi.mock("@/hooks/useCollections", () => ({
  useCollections: () => ({
    data: [
      { id: "c1", name: "Du dimanche" },
      { id: "c2", name: "Vide" },
    ],
  }),
  useCollectionMembers: () => ({ data: h.members }),
  useAddRecipeToCollection: () => mutation(),
  useRemoveRecipeFromCollection: () => mutation(),
  useCreateCollection: () => mutation(),
  useRenameCollection: () => mutation(),
  useDeleteCollection: () => mutation(),
}));
vi.mock("@/hooks/useNutritionHabits", () => ({
  useNutritionHabitsHistory: () => ({ data: [{ name: "Riz basmati", date: "2026-03-18" }] }),
}));
vi.mock("@/components/fitness/RecipeVariantsSheet", () => ({ RecipeVariantsSheet: () => null }));
vi.mock("@/components/fitness/RecipeImportSheet", () => ({
  RecipeImportSheet: ({ onSaved, onClose }: Record<string, (id?: string) => void>) => (
    <button
      onClick={() => {
        onSaved(h.importedId);
        onClose();
      }}
    >
      Ranger
    </button>
  ),
}));

import { RecipeNotebook } from "./RecipeNotebook";

/** Recettes inventées. */
const recipe = (id: string, name: string, over: Partial<RecipeWithMacros> = {}) =>
  ({
    id,
    name,
    servings: 1,
    prep_minutes: 20,
    cook_minutes: 20,
    tags: null,
    is_favorite: false,
    instructions: "Coupe.\nCuis.",
    ai_summary: null,
    source_url: null,
    source_kind: null,
    per_serving_fiber: null,
    perServingMacros: { calories: 400, protein: 30, carbs: 40, fat: 10 },
    ingredients: [
      { id: `${id}-1`, name: "Riz", quantity: 100, unit: "g", grams: 100, category: null },
      { id: `${id}-2`, name: "Œufs", quantity: 2, unit: "pièce", grams: 100, category: null },
    ],
    ...over,
  }) as RecipeWithMacros;
const GRATIN = recipe("r1", "Gratin");
const TARTE = recipe("r2", "Tarte", { tags: ["Dessert"] });
const WOK = recipe("r3", "Wok");

let root: Root;
const onNote = vi.fn();
const onClose = vi.fn();
const render = (openOn: string | null = null) =>
  act(async () =>
    root.render(
      <RecipeNotebook
        date="2026-03-20"
        openOn={openOn}
        pending={false}
        onNote={onNote}
        onClose={onClose}
      />,
    ),
  );
const mount = async (openOn?: string) => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await render(openOn);
};
const button = (label: string) =>
  [...document.body.querySelectorAll<HTMLButtonElement>("button")]
    .filter((b) => (b.getAttribute("aria-label") ?? b.textContent)?.startsWith(label))
    .at(-1)!;
const press = (label: string) => act(async () => button(label).click());
const type = (label: string, value: string) =>
  act(async () => {
    const field = [...document.body.querySelectorAll("label")].find((l) =>
      l.textContent?.startsWith(label),
    )!.control as HTMLInputElement;
    const prototype = Object.getPrototypeOf(field) as object;
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
/** La page du dessus : celle qui se tourne reste un instant dans le document. */
const page = () => [...document.body.querySelectorAll("article")].at(-1)!;
const tab = () => document.body.querySelector('nav [aria-current="true"]')?.textContent;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-20T19:30:00") });
  localStorage.clear();
  vi.clearAllMocks();
  h.recipes = [WOK, TARTE, GRATIN];
  h.members = new Map();
  await mount();
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("« Ton carnet »", () => {
  it("s'ouvre sur la première page, puis là où il s'était arrêté", async () => {
    expect(page().ariaLabel).toBe("Gratin");
    await press("Page suivante");
    expect(page().ariaLabel).toBe("Wok");
    expect(page().textContent).toContain("Page 2 sur 3");
    await act(async () => root.unmount());
    await mount();
    expect(page().ariaLabel).toBe("Wok");
  });

  it("une recette qui change d'onglet emmène sa page : la feuille ouverte ne passe jamais à une autre", async () => {
    h.recipes = [WOK, TARTE, { ...GRATIN, tags: ["Dessert"] }];
    await render();
    expect(page().ariaLabel).toBe("Gratin");
    expect(tab()).toBe("Dessert");
  });

  it("« Je l'ai faite » note une part au repas du moment, ou ce qu'on choisit", async () => {
    await press("Je l'ai faite, noter au dîner");
    expect(onNote).toHaveBeenLastCalledWith("diner", [
      expect.objectContaining({ name: "Gratin", calories: 400, serving_count: 1, recipe_id: "r1" }),
    ]);
    await press("1 part");
    await press("Un quart de part en moins");
    await press("Noter au dîner");
    expect(onNote).toHaveBeenLastCalledWith("diner", [
      expect.objectContaining({ calories: 300, serving_count: 0.75 }),
    ]);
  });

  it("coche ce qui a été mangé récemment, et seulement ça", () => {
    const checked = [...page().querySelectorAll('[aria-label="mangé récemment"]')];
    expect(checked.map((check) => check.closest("li")!.textContent)).toEqual([
      expect.stringContaining("Riz"),
    ]);
  });

  it("sans étapes, le résumé ; sans rien, elle le dit et propose de les écrire", async () => {
    expect([...page().querySelectorAll("ol li")]).toHaveLength(2);
    expect(button("Écrire les étapes")).toBeUndefined();
    h.recipes = [{ ...GRATIN, instructions: null, ai_summary: "Un gratin doré." }];
    await render();
    expect(page().textContent).toContain("Un gratin doré.");
    h.recipes = [{ ...GRATIN, instructions: null }];
    await render();
    expect(page().textContent).toContain("Pas d'étapes pour celle-ci.");
    expect(button("Écrire les étapes")).toBeDefined();
  });

  it("le sommaire ne propose que les étiquettes qui ont une recette", async () => {
    h.members = new Map([["c1", ["r3"]]]);
    await render();
    await press("Sommaire");
    expect(button("Du dimanche")).toBeDefined();
    expect(button("Vide")).toBeUndefined();
    expect(button("Favoris")).toBeUndefined();
    await press("Du dimanche");
    expect([...page().querySelectorAll("li")]).toHaveLength(1);
    await press("Wok");
    expect(page().ariaLabel).toBe("Wok");
  });

  it("supprimer demande d'abord, puis revient au sommaire", async () => {
    await press("Modifier, variantes et plus");
    await press("Supprimer");
    expect(h.remove).not.toHaveBeenCalled();
    h.remove.mockImplementation((_id, { onSuccess }) => onSuccess());
    await press("Supprimer");
    expect(h.remove).toHaveBeenCalledWith("r1", expect.anything());
    expect(page().ariaLabel).toBe("Sommaire");
  });

  it("réanalyser compare d'abord, et n'efface pas les étapes quand la vidéo n'en donne pas", async () => {
    h.reanalyzed = {
      title: "Gratin refait",
      servings: 2,
      perServing: { calories: 350, proteins: 28, carbs: 30, fats: 9, fiber: 4 },
      ingredients: [],
      instructions: null,
      confidence: 0.9,
    };
    h.recipes = [{ ...GRATIN, source_url: "https://exemple.test/v", source_kind: "instagram" }];
    await render();
    await press("Modifier, variantes et plus");
    await press("Réanalyser la vidéo");
    expect(h.update).not.toHaveBeenCalled();
    await press("Prendre la nouvelle");
    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Gratin refait", instructions: "Coupe.\nCuis." }),
      expect.anything(),
    );
  });

  it("une recette importée ouvre sa page dès qu'elle est dans le carnet", async () => {
    h.importedId = "r9";
    await press("Ajouter une recette");
    await press("Ranger");
    expect(page().ariaLabel).toBe("Gratin");
    h.recipes = [...h.recipes, recipe("r9", "Zarzuela")];
    await render();
    expect(page().ariaLabel).toBe("Zarzuela");
  });

  it("un carnet vide invite à y coller une recette", async () => {
    h.recipes = [];
    await render();
    expect(page().textContent).toContain("Ta première page est blanche");
  });
});

describe("modifier une recette", () => {
  beforeEach(async () => {
    await press("Modifier, variantes et plus");
    await press("Modifier");
  });
  const field = (id: string) => document.getElementById(id) as HTMLInputElement;

  it("un poids effacé puis retapé redonne les bonnes valeurs", async () => {
    await type("Poids : Riz", "");
    expect(field("recipe-calories").value).toBe("200");
    await type("Poids : Riz", "3");
    await type("Poids : Riz", "300");
    expect(field("recipe-calories").value).toBe("800");
    await type("Poids : Riz", "100");
    expect(field("recipe-calories").value).toBe("400");
  });

  it("changer le nom ne réécrit pas les ingrédients", async () => {
    await type("Nom", "Gratin doré");
    await press("Enregistrer");
    const [patch] = h.update.mock.calls[0];
    expect(patch).toMatchObject({ name: "Gratin doré", per_serving_calories: 400 });
    expect(patch).not.toHaveProperty("ingredients");
  });

  it("le poids suit la quantité, les valeurs suivent les parts, et tout s'enregistre", async () => {
    await type("Quantité : Œufs", "3");
    expect(field("recipe-calories").value).toBe("500");
    await type("Parts", "2");
    await type("Protéines (g)", "20,5");
    await type("Étapes, une par ligne", "Mélange.\nCuis.");
    await press("Enregistrer");
    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "r1",
        servings: 2,
        per_serving_calories: 250,
        per_serving_proteins: 20.5,
        instructions: "Mélange.\nCuis.",
        ingredients: [
          expect.objectContaining({ name: "Riz", quantity: 100, grams: 100 }),
          expect.objectContaining({ name: "Œufs", quantity: 3, grams: 150 }),
        ],
      }),
      expect.anything(),
    );
  });
});
