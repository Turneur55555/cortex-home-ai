// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ToNote } from "@/hooks/useToNote";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const holder = vi.hoisted(() => ({ toNote: {} as unknown, addMeal: vi.fn() }));
vi.mock("@/hooks/useToNote", () => ({ useToNote: () => holder.toNote }));
vi.mock("@/hooks/useAddMealEntries", () => ({
  useAddMealEntries: () => ({ addMeal: holder.addMeal, isPending: false }),
}));
vi.mock("@/components/corps/WeighInEntry", () => ({ WeighInEntry: () => null }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

import { ToNoteCard } from "./ToNoteCard";

const entry = (name: string, calories: number, proteins: number) => ({
  name,
  calories,
  proteins,
  carbs: 0,
  fats: 0,
});
const DINNER = [
  entry("Riz blanc, cru", 175, 4),
  entry("Blanc de poulet cru", 161, 35),
  entry("Harissa (sauce au piment), préemballée", 38, 1),
];
const base = { today: "2026-12-30", yesterday: "2026-12-29", dinner: true, weighIn: null };
const usual = {
  items: DINNER.map((item) => ({ key: item.name, grams: null, entry: item })),
  totals: { calories: 374 },
} as unknown as ToNote["usualDinner"];

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  localStorage.clear();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});
const show = (toNote: Partial<ToNote>) => {
  holder.toNote = { ...base, usualDinner: null, ...toNote };
  act(() => root.render(<ToNoteCard />));
  return container.textContent ?? "";
};

describe("À noter : le dîner d'hier", () => {
  it("montre ce qu'un toucher va noter, puis note exactement ça", () => {
    const text = show({ usualDinner: usual });
    expect(text).toContain("Mardi 29 : rien de noté");
    expect(text).toContain("Poulet, riz, harissa");
    const button = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.startsWith("Comme d'habitude"),
    );
    expect(button?.textContent).toBe("Comme d'habitude · 374 kcal");
    act(() => button!.click());
    expect(holder.addMeal).toHaveBeenCalledWith("2026-12-29", "diner", DINNER);
  });

  it("sans dîner habituel : rien n'est deviné, on choisit", () => {
    const text = show({});
    expect(text).toContain("Choisir un dîner");
    expect(text).not.toContain("Comme d'habitude");
  });

  it("rien ne manque : pas de carte", () => {
    expect(show({ dinner: false })).toBe("");
  });
});
