// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Corps } from "@/hooks/useCorps";
import { readLastKnown, writeLastKnown } from "@/lib/lastKnown";

/** « Faire le point » : une mesure à la fois, rien d'écrit avant la fin, rien de perdu en route. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const add = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/hooks/useBodyTracking", () => ({ useAddBodyMeasurement: () => add }));
vi.mock("@/hooks/useBodyScrollLock", () => ({ useBodyScrollLock: () => {} }));

import { CheckIn } from "./CheckIn";

const TODAY = "2027-03-31";
const corps = {
  today: TODAY,
  rows: [{ date: "2027-02-01", created_at: null, weight: 81, waist: 90, neck: 40 }],
  facts: { profile: { heightCm: 180, sex: "homme" } },
} as unknown as Corps;

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();
const dialog = () => document.body.querySelector('[role="dialog"]')!;
const title = () => dialog().querySelector("h1")!.textContent;
const text = () => (dialog().textContent ?? "").replace(/[\u00a0\u202f]/g, " ");
const click = (name: string) =>
  act(async () => {
    const found = [...dialog().querySelectorAll<HTMLElement>("button")].find(
      (element) => (element.getAttribute("aria-label") ?? element.textContent) === name,
    );
    if (!found) throw new Error(`Bouton « ${name} » introuvable`);
    found.click();
  });
const type = (value: string, index = 0) =>
  act(async () => {
    const input = dialog().querySelectorAll("input")[index];
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const answer = async (value: string) => {
  await type(value);
  await click("Suivant");
};
const skip = async (times: number) => {
  for (let i = 0; i < times; i += 1) await click("Passer");
};
const show = () => act(() => root.render(<CheckIn corps={corps} onClose={onClose} />));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Faire le point", () => {
  it("de la balance au récapitulatif : une seule ligne, sans les mesures passées", async () => {
    show();
    expect(title()).toBe("Poids");
    expect(text()).toContain("81 kg le 1er févr.");
    await answer("80,4");
    expect(title()).toBe("Taille");
    await answer("88");
    await answer("40");
    await skip(6);
    expect(title()).toBe("Masse grasse");
    expect(text()).toContain("à 3 ou 4 points près");
    await click("Suivant");
    expect(title()).toBe("Ton point");
    expect(text()).toContain("−0,6 depuis le 1er févr.");
    expect(add.mutate).not.toHaveBeenCalled();
    await click("Enregistrer");
    expect(add.mutate).toHaveBeenCalledOnce();
    expect(add.mutate.mock.calls[0][0]).toEqual({
      date: TODAY,
      weight: 80.4,
      waist: 88,
      neck: 40,
      body_fat: 16.9,
      body_fat_method: "measurements",
      body_fat_formula: "navy_v1",
      body_fat_height_cm: 180,
      body_fat_sex: "homme",
    });
  });

  it("ce que la balance affiche l'emporte sur le calcul au mètre", async () => {
    show();
    await skip(9);
    expect(text()).toContain("recopie ce qu'affiche ta balance");
    await type("19", 0);
    await type("61,5", 1);
    await click("Suivant");
    await click("Enregistrer");
    expect(add.mutate.mock.calls[0][0]).toEqual({
      date: TODAY,
      body_fat: 19,
      body_fat_method: "bioimpedance",
      muscle_mass: 61.5,
    });
  });

  it("une valeur impossible est refusée, une valeur surprenante se confirme", async () => {
    show();
    await answer("804");
    expect(title()).toBe("Poids");
    expect(text()).toContain("Entre 30 et 300 kg.");
    await answer("70");
    expect(title()).toBe("Poids");
    expect(text()).toContain("11 kg de moins que le 1er févr. : c'est bien ça ?");
    await click("Oui, c'est ça");
    expect(title()).toBe("Taille");
  });

  it("revenir en arrière retrouve la valeur, et la vider l'enlève", async () => {
    show();
    await answer("80,4");
    await click("Revenir");
    expect(dialog().querySelector("input")!.value).toBe("80,4");
    await click("Passer");
    await click("Revenir");
    expect(dialog().querySelector("input")!.value).toBe("");
  });

  it("rien de noté : rien à enregistrer", async () => {
    show();
    await skip(9);
    await click("Suivant");
    expect(title()).toBe("Rien de noté");
    const save = [...dialog().querySelectorAll("button")].at(-1)!;
    expect(save.textContent).toBe("Enregistrer");
    expect(save.disabled).toBe(true);
  });

  it("fermé en route, le point reprend où il en était ; enregistré, il s'efface", async () => {
    show();
    await answer("80,4");
    act(() => root.unmount());
    root = createRoot(container);
    show();
    expect(title()).toBe("Taille");
    await skip(8);
    await click("Suivant");
    add.mutate.mockImplementationOnce((_row, { onSuccess }) => onSuccess());
    await click("Enregistrer");
    expect(onClose).toHaveBeenCalledOnce();
    expect(readLastKnown("u1", "check_in")?.data).toBeNull();
  });

  it("le brouillon d'un autre jour ne se mélange pas à celui d'aujourd'hui", () => {
    writeLastKnown("u1", "check_in", { date: "2027-03-30", step: 3, values: { weight: 79 } });
    show();
    expect(title()).toBe("Poids");
    expect(dialog().querySelector("input")!.value).toBe("");
  });
});
