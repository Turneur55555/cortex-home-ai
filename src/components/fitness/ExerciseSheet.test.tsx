// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ExerciseSession } from "@/hooks/useExercisePast";
import { heldFor } from "@/lib/fitness/timedSets";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({ sessions: [] as unknown[], isLoading: false }));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => "2026-10-14" }));
vi.mock("@/hooks/useExercisePast", () => ({
  useExercisePast: () => ({ sessions: h.sessions, isLoading: h.isLoading }),
}));
vi.mock("@/hooks/use-fitness", () => ({ useWorkouts: () => ({ data: [] }) }));
vi.mock("@/hooks/useBodyTracking", () => ({ useBodyMeasurements: () => ({ data: [] }) }));
vi.mock("@/hooks/useTrainingObjective", () => ({
  useTrainingObjective: () => ({ objective: null, setObjective: vi.fn() }),
}));
vi.mock("@/hooks/useDeepExerciseAI", () => ({
  useDeepExerciseAI: () => ({ text: null, isLoading: false, error: null, run: vi.fn() }),
}));
vi.mock("@/hooks/useExerciseCatalogEntry", () => ({
  useExerciseCatalogEntry: () => ({
    data: {
      category: "Dos",
      aliases: ["Rowing assis"],
      description: null,
      equipment: "Poulie",
      instructionSteps: ["Assieds-toi face à la poulie.", "Tire vers le bas des côtes."],
      picture: null,
    },
  }),
}));

import { ExerciseSheet, type ExerciseSheetActions } from "./ExerciseSheet";

let root: Root;
const onClose = vi.fn();
// Exercice, dates et charges inventés : le dépôt est public.
const NAME = "Rowing T-bar machine";

const past = (...days: Array<[date: string, ...sets: ExerciseSession["sets"]]>) =>
  days.map(([date, ...sets]) => ({ workoutId: date, date, sets }));
const times = (count: number, reps: number, weight: number | null) =>
  Array.from({ length: count }, () => ({ reps, weight }));

function render(actions?: ExerciseSheetActions, extra = {}) {
  act(() =>
    root.render(
      <ExerciseSheet exerciseName={NAME} onClose={onClose} actions={actions} {...extra} />,
    ),
  );
}

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  onClose.mockClear();
  h.isLoading = false;
  h.sessions = past(
    ["2026-05-09", ...times(3, 10, 30)],
    ["2026-10-02", ...times(3, 10, 40)],
    ["2026-10-07", ...times(3, 10, 40)],
    ["2026-10-12", ...times(3, 10, 45)],
  );
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const text = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
const button = (label: string) =>
  [...document.body.querySelectorAll("button")].find(
    (b) => b.textContent?.includes(label) || b.getAttribute("aria-label")?.startsWith(label),
  );
const click = (label: string) =>
  act(() => button(label)!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const dialog = () => document.body.querySelector('[role="dialog"]')?.textContent ?? "";

it("les marches, celle d'après, et la marque qui y mène", () => {
  render();
  expect(text()).toContain("4 séances, +15 kg depuis mai");
  const steps = [...document.body.querySelectorAll('[aria-label="Marche par marche"] li')];
  expect(steps.map((li) => li.textContent)).toEqual([
    expect.stringMatching(/^30.*9 mai1 séance$/),
    expect.stringMatching(/^40.*2 oct\.2 séances$/),
    expect.stringMatching(/^45.*lundi3 × 10$/),
    "50la suivante",
    expect.anything(), // le geste, posé sur la marche
  ]);
  expect(text()).toContain("Pour monter45 kg × 11Lundi45 × 10, trois fois");
});

it("redescendu : la marche du haut reste, et la marque part d'où l'on est", () => {
  h.sessions = past(
    ["2026-09-15", ...times(3, 10, 40)],
    ["2026-09-22", ...times(3, 10, 40)],
    ["2026-09-29", ...times(3, 10, 30)],
  );
  render();
  expect(text()).toContain("−10 kg depuis");
  expect(text()).toContain("Pour remonter30 kg × 11");
  expect(text()).not.toContain("la suivante");
});

it("une séance sans charge notée ne donne pas la marque", () => {
  h.sessions = past(["2026-09-14", ...times(3, 12, 10)], ["2026-10-07", ...times(3, 12, null)]);
  render();
  expect(text()).toContain("Pour monter10 kg × 13Le 14 septembre10 × 12, trois fois");
});

it("jamais fait : le geste à la place de l'escalier, et aucune séance à ouvrir", () => {
  h.sessions = [];
  render({ onStartSession: vi.fn() });
  expect(text()).toContain("Pas encore fait");
  expect(document.body.querySelector('[aria-label="Marche par marche"]')).toBeNull();
  expect(text()).not.toContain("Pour monter");
  expect((button("Séances") as HTMLButtonElement).disabled).toBe(true);
  expect(button("Lancer avec cet exercice")).toBeTruthy();
});

it("pendant le chargement, il ne dit pas « Pas encore fait »", () => {
  h.sessions = [];
  h.isLoading = true;
  render();
  expect(text()).not.toContain("Pas encore fait");
});

it("les séances : le record, la marche gagnée, et chaque fois", () => {
  render();
  click("Séances");
  expect(dialog()).toContain("4 depuis mai");
  expect(dialog()).toContain("45 kg × 10");
  const rows = [...document.body.querySelectorAll('[aria-label="Chaque séance"] > li')];
  expect(rows.map((li) => li.textContent?.includes("Marche gagnée"))).toEqual([
    true,
    false,
    true,
    false,
  ]);
  expect(rows[0].textContent).toContain("lundi 12 octobre");
});

it("le geste : ses étapes, sans en inventer", () => {
  render();
  expect(button("Le geste")?.textContent).toContain("2 étapes");
  click("Le geste");
  expect(dialog()).toContain("Assieds-toi face à la poulie.");
  expect(dialog()).toContain("Aussi appelé : Rowing assis");
});

it("le menu : la même marque chez le coach, « Modifier » se referme avant d'agir", () => {
  const onEdit = vi.fn();
  render({ onEdit });
  click("Options");
  click("L'avis du coach");
  expect(text()).toContain("Vise 45 kg × 11.");
  expect(text()).not.toContain("2,5 kg");

  click("Options");
  click("Modifier");
  expect(onEdit).toHaveBeenCalledTimes(1);
  expect(onClose).not.toHaveBeenCalled();
});

it("au temps : des secondes, et pas d'avis en répétitions", () => {
  h.sessions = past(["2026-10-10", { ...heldFor(60), weight: 12 }]);
  render();
  expect(text()).toContain("Pour monter12 kg × 1 min 05");
  click("Options");
  expect(button("Partager mon record")).toBeTruthy();
  expect(button("L'avis du coach")).toBeUndefined();
});
