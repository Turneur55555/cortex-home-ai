// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({ workouts: [] as unknown[] }));
const mutation = vi.hoisted(() => () => ({
  mutate: () => undefined,
  mutateAsync: async () => undefined,
  isPending: false,
}));
vi.mock("@/hooks/useExerciseCatalog", () => ({
  useFullExerciseCatalog: () => ({
    data: [
      {
        id: "1",
        name: "Hack squat machine",
        category: "Jambes",
        sort_order: 100,
        created_at: "2026-12-26T00:00:00Z",
        owned: true,
      },
    ],
    isLoading: false,
  }),
  useAddExercise: mutation,
  useDeleteExercise: mutation,
  useUpdateExercise: mutation,
  usePromoteExercise: mutation,
}));
vi.mock("@/hooks/useUserExercisePhotos", () => ({ useUserExercisePhotos: () => ({}) }));
vi.mock("@/hooks/use-fitness", () => ({
  useActiveWorkout: () => ({ data: null }),
  useAddExerciseToActiveWorkout: mutation,
  useStartWorkoutFromTemplate: mutation,
  useTrainingHistory: () => ({ data: h.workouts, isLoading: false }),
}));
vi.mock("@/hooks/useExercisePast", () => ({
  useExercisePast: () => ({ sessions: [], isLoading: false }),
}));
vi.mock("@/hooks/useExerciseAnalysis", async () => {
  const { analyzeExercise } = await import("@/lib/fitness/analysis");
  return {
    useExerciseAnalysis: (exerciseName: string) => ({
      analysis: analyzeExercise({ exerciseName, sessions: [], recovery: [], profile: {} }),
      isTimed: false,
    }),
  };
});
vi.mock("@/hooks/useExerciseCatalogEntry", () => ({
  useExerciseCatalogEntry: () => ({
    data: { aliases: [], instructionSteps: ["Dos contre le coussin."], picture: null },
  }),
}));
vi.mock("./exercise-sheet/AdviceSheet", () => ({ AdviceSheet: () => null }));

import { ExerciseExplorerSheet } from "./ExerciseExplorerSheet";

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  onClose.mockClear();
  act(() => root.render(<ExerciseExplorerSheet mode="catalog" onClose={onClose} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const click = (el: Element | undefined | null) =>
  act(() => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const button = (label: string) =>
  [...document.body.querySelectorAll("button")].find(
    (b) => b.textContent?.includes(label) || b.getAttribute("aria-label")?.startsWith(label),
  );
const fiche = () => document.body.querySelector('section[aria-label="Hack squat machine"]');
/** Le niveau de la couche posée sur la page (sous `body`) : c'est lui qui dit qui cache qui. */
const layer = (el: Element | null | undefined) => {
  let top = el;
  while (top?.parentElement && top.parentElement !== document.body) top = top.parentElement;
  return Number(top?.className.match(/z-\[?(\d+)/)?.[1]);
};

it("la fiche s'ouvre au-dessus du catalogue", () => {
  const catalogue = layer(button("Hack squat machine"));
  click(button("Hack squat machine"));
  expect(layer(fiche())).toBeGreaterThan(catalogue);
});

it("« Modifier », depuis la fiche, s'ouvre au-dessus de la fiche", () => {
  click(button("Hack squat machine"));
  const page = layer(fiche());
  click(button("Options"));
  click(button("Modifier"));
  expect(layer(button("Sauvegarder"))).toBeGreaterThan(page);

  click(button("Annuler"));
  expect(button("Sauvegarder")).toBeUndefined();
  expect(onClose).not.toHaveBeenCalled();
});

it("un appui dans la fiche ne ferme pas le catalogue, et « Retour » y revient", () => {
  click(button("Hack squat machine"));
  click(button("Le geste"));
  click(
    [...document.body.querySelectorAll("li")].find((li) => li.textContent?.includes("Dos contre")),
  );
  expect(onClose).not.toHaveBeenCalled();

  click(fiche()?.querySelector('[aria-label="Retour"]'));
  expect(onClose).not.toHaveBeenCalled();
  expect(fiche()).toBeNull();
  expect(button("Hack squat machine")).toBeTruthy();
});

it("un exercice déjà fait est une carte avec son record ; le toucher en séance le choisit", () => {
  h.workouts = [
    {
      id: "w1",
      name: "Jambes",
      date: "2026-12-01",
      created_at: "2026-12-01T10:00:00Z",
      status: "completed",
      discipline: "muscu",
      duration_minutes: 30,
      exercises: [
        {
          id: "e1",
          name: "Hack squat machine",
          sets: 3,
          reps: 8,
          weight: 60,
          exercise_reference_id: "1",
        },
      ],
    },
  ];
  const onPick = vi.fn();
  const recent = { name: "Hack squat machine", lastSets: 3, lastReps: 8, lastWeight: 60 };
  act(() =>
    root.render(
      <ExerciseExplorerSheet
        mode="picker"
        onClose={onClose}
        onPick={onPick}
        recentExercises={[recent]}
      />,
    ),
  );
  const card = document.body.querySelector(".cut-card");
  expect(card?.textContent).toBe("60kgHack squat machine1 fois");
  click(card);
  expect(onPick).toHaveBeenCalledWith(
    expect.objectContaining({ name: "Hack squat machine", sets: "3", reps: "8", weight: "60" }),
  );
  h.workouts = [];
});
