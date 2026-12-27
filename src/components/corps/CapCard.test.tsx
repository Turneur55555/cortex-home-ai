// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCap, type CapInput } from "@/lib/fitness/goalCap";
import type { WeighIn } from "@/lib/fitness/weightLog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@/components/corps/WeighInEntry", () => ({
  WeighInEntry: ({ lastWeightKg }: { lastWeightKg: number }) => (
    <form data-testid="weigh-in">{lastWeightKg}</form>
  ),
}));
vi.mock("@/components/corps/WeightCard", () => ({
  WeightCard: () => <div data-testid="weight-card" />,
  FirstWeighIn: () => <a href="/corps?onglet=mesures">Me peser</a>,
}));

import { CapCard } from "./CapCard";

const TODAY = "2026-04-06";
const input: CapInput = {
  today: TODAY,
  goal: "fat_loss",
  startDate: "2026-03-02",
  startingWeightKg: 90,
  weighIns: [],
  needsKcal: 2700,
  targetKcal: 2000,
  changes: [],
  paceKgPerWeek: null,
};
const weighed = (...entries: Array<[string, number]>): WeighIn[] =>
  entries.map(([date, weightKg]) => ({ date, weightKg }));

let container: HTMLDivElement;
let root: Root;
const text = () => (container.textContent ?? "").replace(/\s/g, " ");
const chart = () => container.querySelector("svg[role=img]");
const button = () =>
  container.querySelector<HTMLButtonElement>('button[aria-label="Me peser"]') ??
  [...container.querySelectorAll("button")].find((b) => b.textContent === "Me peser");
const show = (over: Partial<CapInput> = {}, state = {}) => {
  const all = { ...input, ...over };
  act(() =>
    root.render(
      <CapCard
        cap={buildCap(all)}
        loading={false}
        failed={false}
        lastWeighIn={all.weighIns.at(-1) ?? null}
        today={all.today}
        {...state}
      />,
    ),
  );
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("CapCard", () => {
  it("le prévu, le réel, et la courbe des deux", () => {
    show({ weighIns: weighed(["2026-04-02", 91.2], ["2026-04-06", 91.6]) });
    expect(text()).toContain("Ton cap, depuis le 2 mars");
    expect(text()).toContain("−3 kgprévus à 2 000 kcal");
    expect(text()).toContain("+1,4 kgsur ta balance");
    expect(chart()?.getAttribute("aria-label")).toBe(
      "Depuis le 2 mars, départ à 90 kg, prévu aujourd'hui : 86,8 kg, ta balance : 91,4 kg",
    );
  });

  it("se peser reste à un toucher", async () => {
    show({ weighIns: weighed(["2026-04-06", 91.6]) });
    await act(async () => button()!.click());
    expect(container.querySelector('[data-testid="weigh-in"]')?.textContent).toBe("91.6");
  });

  it("trop tôt : le rythme et l'attente, aucun verdict ni courbe", () => {
    show({ today: "2026-03-07", weighIns: weighed(["2026-03-06", 91]) });
    expect(text()).toContain("−0,6 kgprévu par semaine");
    expect(text()).toContain("9 joursavant ton premier bilan");
    expect(text()).not.toContain("sur ta balance");
    expect(chart()).toBeNull();
  });

  it("dernière pesée trop vieille : son poids et sa date, jamais un écart d'aujourd'hui", () => {
    show({ weighIns: weighed(["2026-03-15", 88]) });
    expect(text()).toContain("88 kgpesé il y a 22 jours");
    expect(text()).not.toContain("sur ta balance");
    expect(button()?.textContent).toBe("Me peser");
  });

  it("jamais pesé : une invitation, aucun chiffre", () => {
    show({ startingWeightKg: null });
    expect(text()).toContain("Pèse-toi une première fois");
    expect(text()).not.toMatch(/\d+ kg/);
  });

  it("sans calories visées ni rythme : le prévu manque, et on dit pourquoi", () => {
    show({ targetKcal: null, weighIns: weighed(["2026-04-06", 89]) });
    expect(text()).toContain("?prévu : complète tes calories dans Santé");
    expect(text()).toContain("−1 kgsur ta balance");
  });

  it("calories changées en route : pas un chiffre qui n'a valu qu'une partie du temps", () => {
    show({
      weighIns: weighed(["2026-04-06", 89]),
      changes: [{ date: "2026-03-16", fromKcal: 2200, toKcal: 2000 }],
    });
    expect(text()).toContain("prévus avec tes calories visées");
  });

  it("sans objectif, ou pesées illisibles : la carte du poids ; en chargement : ni l'une ni l'autre", () => {
    const weight = () => container.querySelector('[data-testid="weight-card"]');
    show({}, { cap: null });
    expect(weight()).not.toBeNull();
    show({}, { failed: true });
    expect(weight()).not.toBeNull();
    show({}, { loading: true });
    expect(weight()).toBeNull();
    expect(text()).toBe("");
  });
});
