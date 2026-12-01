// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AiMealItemsReview } from "./AiMealItemsReview";
import type { AiMealItem } from "@/lib/nutrition/aiMealGrounding";

/**
 * Révision des aliments proposés par l'IA (photo / voix) :
 * - corriger le poids fait suivre les macros (avant : kcal de l'ancien poids
 *   gardés → valeur /100 g enregistrée fausse) ;
 * - des macros corrigés à la main sont gardés tels quels ;
 * - un aliment reconnu dans le journal le dit.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement | null = null;
let latest: AiMealItem[] = [];

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

const POULET: AiMealItem = {
  name: "Poulet",
  grams: 150,
  calories: 248,
  proteins: 46.5,
  carbs: 0,
  fats: 5.4,
};

function Harness({ initial }: { initial: AiMealItem[] }) {
  const [items, setItems] = useState(initial);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  latest = items;
  return (
    <AiMealItemsReview
      items={items}
      onItemsChange={setItems}
      editingIdx={editingIdx}
      onEditingIdxChange={setEditingIdx}
    />
  );
}

function mount(initial: AiMealItem[]) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(<Harness initial={initial} />));
}

function byLabel(label: string): HTMLInputElement {
  const el = host!.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  if (!el) throw new Error(`champ introuvable : ${label}`);
  return el;
}

function click(selector: string, text?: string) {
  const buttons = [...host!.querySelectorAll<HTMLButtonElement>(selector)];
  const btn = text ? buttons.find((b) => b.textContent?.includes(text)) : buttons[0];
  if (!btn) throw new Error(`bouton introuvable : ${selector} ${text ?? ""}`);
  act(() => btn.click());
}

/** Saisie dans un champ contrôlé par React. */
function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("AiMealItemsReview", () => {
  it("corriger le poids fait suivre les macros, à l'écran puis à la validation", () => {
    mount([POULET]);
    click('button[aria-label="Modifier"]');
    type(byLabel("Poids en grammes"), "200");
    // Les kcal du nouveau poids sont visibles avant de valider.
    expect(byLabel("kcal").value).toBe("331");
    click("button", "Valider");
    expect(latest[0]).toMatchObject({ grams: 200, calories: 331, proteins: 62, fats: 7.2 });
    expect(host!.textContent).toContain("200 g · 331 kcal");
  });

  it("des macros corrigés à la main ne suivent plus le poids", () => {
    mount([POULET]);
    click('button[aria-label="Modifier"]');
    type(byLabel("kcal"), "300");
    type(byLabel("Poids en grammes"), "200");
    expect(byLabel("kcal").value).toBe("300");
    click("button", "Valider");
    expect(latest[0]).toMatchObject({ grams: 200, calories: 300, proteins: 46.5 });
  });

  it("annuler ne change rien", () => {
    mount([POULET]);
    click('button[aria-label="Modifier"]');
    type(byLabel("Poids en grammes"), "500");
    click("button", "Annuler");
    expect(latest[0]).toEqual(POULET);
  });

  it("signale un aliment calculé avec les valeurs du journal", () => {
    mount([{ ...POULET, name: "Poulet (blanc cuit)", groundedOn: "Poulet (blanc cuit)" }]);
    expect(host!.textContent).toContain("Valeurs de ton journal");
  });

  it("retirer un aliment le sort de la liste", () => {
    mount([POULET, { ...POULET, name: "Riz" }]);
    click('button[aria-label="Retirer"]');
    expect(latest.map((i) => i.name)).toEqual(["Riz"]);
  });
});
