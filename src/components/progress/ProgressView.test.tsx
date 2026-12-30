// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const holder = vi.hoisted(() => ({ stalled: [] as unknown[] }));
const session = {
  id: "s1",
  date: "2026-12-28",
  name: "Dos",
  status: "completed",
  discipline: "muscu",
  duration_minutes: 40,
  exercises: [
    {
      id: "e1",
      name: "Tirage vertical",
      weight: null,
      sets: null,
      reps: null,
      exercise_sets: [{ id: "x", set_number: 1, reps: 10, weight: 70, completed: true }],
    },
  ],
};
vi.mock("@/hooks/use-fitness", () => ({
  useTrainingHistory: () => ({ data: [session], isLoading: false }),
}));
vi.mock("@/hooks/usePlayerCard", () => {
  const stat = { value: 60, value30: 60, locked: false, palier: null };
  const groups = ["pec", "dos", "epaules", "bras", "jambes", "abdos"];
  return {
    usePlayerCard: () => ({
      card: {
        startDate: "2026-06-16",
        stats: Object.fromEntries(groups.map((group) => [group, { group, ...stat }])),
        stalled: holder.stalled,
      },
    }),
  };
});
vi.mock("@/components/progress/PaliersSection", () => ({ PaliersSection: () => null }));
vi.mock("@/components/progress/SheetSection", () => ({ SheetSection: () => null }));
vi.mock("@tanstack/react-router", () => ({ Link: () => null }));

import { ProgressView } from "./ProgressView";

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  holder.stalled = [
    {
      key: "tirage",
      exerciseName: "Tirage vertical",
      count: 26,
      best: { weight: 70, reps: 10, points: 930 },
      target: { weight: 70, reps: 11, points: 957 },
    },
    {
      key: "dips",
      exerciseName: "Dips",
      count: 9,
      best: { weight: null, reps: 10, points: 100 },
      target: { weight: null, reps: 11, points: 110 },
    },
  ];
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = () => {
  act(() => root.render(<ProgressView title="Progrès" />));
  const fold = [...container.querySelectorAll("button")].find((b) =>
    b.textContent?.startsWith("Exercices à relancer"),
  );
  act(() => fold!.click());
  return (container.textContent ?? "").replaceAll("\u00a0", " ");
};

describe("Progrès : une seule consigne par exercice bloqué", () => {
  it("la même phrase en haut de la page et dans la liste", () => {
    const text = show();
    const sentence = /26 séances à 70 kg × 10\. Essaie 11 répétitions à 70 kg\./g;
    expect(text.match(sentence)).toHaveLength(2);
    expect(text).not.toMatch(/baisse/i);
  });

  it("au poids du corps : des répétitions, jamais « 0 kg »", () => {
    const text = show();
    expect(text).toContain("9 séances à 10 répétitions. Essaie 11 répétitions.");
    expect(text).not.toMatch(/\b0 kg/);
  });

  it("rien de bloqué ni d'oublié : on le dit", () => {
    holder.stalled = [];
    expect(show()).toContain("Rien à signaler");
  });
});
