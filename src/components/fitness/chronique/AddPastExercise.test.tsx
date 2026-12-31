// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * Un exercice oublié, ajouté à une séance finie. Avant le 31/12/2026, il ne laissait aucune vraie série : son tonnage
 * restait à zéro et la carte joueur ne le voyait pas.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  add: vi.fn(async (_input: unknown) => undefined),
  workouts: [] as unknown[],
}));
vi.mock("@/hooks/use-fitness", () => ({ useTrainingHistory: () => ({ data: h.workouts }) }));
vi.mock("@/hooks/usePastSession", () => ({
  useAddPastExercise: () => ({ mutateAsync: h.add, isPending: false }),
}));
vi.mock("@/components/fitness/ExercisePickerSheet", () => ({
  ExercisePickerSheet: ({ onSelect }: { onSelect: (picked: { name: string }) => void }) => (
    <>
      {["Rowing barre", "Jamais fait"].map((name) => (
        <button key={name} onClick={() => onSelect({ name })}>
          {name}
        </button>
      ))}
    </>
  ),
}));

import { AddPastExercise } from "./AddPastExercise";

const WORKOUT = { id: "w-jour", name: "Séance du jeudi", date: "2026-12-31" };
const past = (id: string, date: string, weight: number) => ({
  id,
  date,
  name: "Dos",
  status: "completed",
  discipline: "muscu",
  created_at: `${date}T12:00:00Z`,
  exercises: [
    {
      id: `${id}-e`,
      name: "Rowing barre",
      exercise_sets: [1, 2, 3].map((n) => ({
        id: `${id}-${n}`,
        set_number: n,
        reps: 10,
        weight,
        completed: true,
      })),
    },
  ],
});

const onClose = vi.fn();
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.clearAllMocks();
  h.workouts = [past("w-avant", "2026-12-28", 62), past("w-vieux", "2026-12-14", 58)];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<AddPastExercise workout={WORKOUT} onClose={onClose} />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const plain = (raw: string | null) => (raw ?? "").replace(/[\u00a0\u202f]/g, " ");
const text = () => plain(document.body.textContent);
const button = (name: string) => {
  const all = [...document.body.querySelectorAll("button")];
  const found = all.find((b) => plain(b.getAttribute("aria-label") ?? b.textContent) === name);
  if (!found) throw new Error(`« ${name} » introuvable : ${text()}`);
  return found;
};
const click = async (...names: string[]) => {
  for (const name of names) await act(async () => button(name).click());
};

describe("AddPastExercise", () => {
  it("ses séries de la dernière fois sont déjà là, et s'ajoutent telles quelles", async () => {
    await click("Rowing barre");
    expect(text()).toContain("Comme le 28 décembre");
    expect(h.add).not.toHaveBeenCalled(); // rien ne s'écrit avant d'avoir dit oui
    await click("Ajouter à la séance");
    const set = { reps: 10, weight: 62 };
    expect(h.add).toHaveBeenCalledWith({
      workoutId: "w-jour",
      name: "Rowing barre",
      sets: [set, set, set],
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("une série se corrige ou s'ajoute avant d'enregistrer", async () => {
    await click("Rowing barre", "Série 3 : 62 kg × 10. Corriger", "6", "5", "Enregistrer");
    await click("Ajouter une série", "Enregistrer", "Ajouter à la séance");
    const [{ sets }] = h.add.mock.calls[0] as [{ sets: { weight: number }[] }];
    expect(sets.map(({ weight }) => weight)).toEqual([62, 62, 65, 65]);
  });

  it("jamais fait : sa série s'ouvre tout de suite, et rien ne s'ajoute tant qu'elle est vide", async () => {
    await click("Jamais fait");
    expect(button("Ajouter à la séance").disabled).toBe(true);
    await click("1", "2", "Enregistrer", "Ajouter à la séance");
    expect(h.add).toHaveBeenCalledWith({
      workoutId: "w-jour",
      name: "Jamais fait",
      sets: [{ reps: 12, weight: null }],
    });
  });
});
