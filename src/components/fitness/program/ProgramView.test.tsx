// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * Le programme (la séance en liste) : ce qu'il écrit, ce qu'il déplie, ce qu'il refuse. Les textes viennent de
 * `lib/fitness/program.ts` (testé à part), la série à faire de `lib/fitness/pilot.ts`.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Write = Record<string, unknown>;
const h = vi.hoisted(() => ({
  updates: [] as Record<string, unknown>[],
  added: [] as Record<string, unknown>[],
  removed: [] as unknown[],
  orders: [] as string[][],
  gyms: [] as unknown[],
  apply: (_write: Record<string, unknown>) => {},
  goal: null as unknown,
}));
vi.mock("@/hooks/use-fitness", () => ({
  useUpdateExerciseSet: () => ({
    mutate: (write: Write) => {
      h.updates.push(write);
      h.apply(write);
    },
  }),
  useAddExerciseSet: () => ({ mutateAsync: async (set: Write) => void h.added.push(set) }),
  useDeleteExerciseSet: () => ({ mutate: (id: string) => h.removed.push(id) }),
  useDeleteExercises: () => ({ mutate: (ids: string[]) => h.removed.push(ids) }),
  useReorderActiveExercises: () => ({ mutate: (order: string[]) => h.orders.push(order) }),
  useUpdateWorkoutGym: () => ({ mutate: (change: Write) => h.gyms.push(change) }),
}));
vi.mock("@/hooks/useUserExercisePhotos", () => ({
  useUpsertExercisePhoto: () => ({ mutate: () => undefined, isPending: false }),
}));
vi.mock("@/hooks/useSessionGoal", () => ({ useSessionGoal: () => h.goal }));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => "2026-12-30" }));
vi.mock("@/lib/pwa/restChime", () => ({ playRestChime: vi.fn(), primeRestChime: vi.fn() }));

import { ProgramView } from "./ProgramView";
import type { ActiveExercise, ActiveWorkout } from "@/hooks/use-fitness";
import { restTimer } from "@/hooks/useRestTimer";
import { indexExerciseHistory } from "@/lib/fitness/startingSets";

type Row = [weight: number | null, reps: number | null, done?: boolean];
const exercise = (name: string, rows: Row[]) =>
  ({
    id: name,
    name,
    created_at: "2026-12-30T17:00:00Z",
    exercise_sets: rows.map(([weight, reps, completed = false], index) => ({
      id: `${name}-${index + 1}`,
      set_number: index + 1,
      weight,
      reps,
      completed,
    })),
  }) as ActiveExercise;

/** La séance du 23 décembre : tout ce qu'on y a fait. */
const historyOf = (...exercises: Array<[name: string, rows: Row[]]>) =>
  indexExerciseHistory([
    {
      id: "avant",
      date: "2026-12-23",
      name: "Pecs",
      status: "completed",
      exercises: exercises.map(([name, rows]) => ({
        name,
        exercise_sets: exercise(name, rows).exercise_sets.map((s) => ({ ...s, completed: true })),
      })),
    },
  ]);
const twice = (row: Row): Row[] => [row, row];
const onPilot = vi.fn();
const onFinish = vi.fn();
const onLeave = vi.fn();
let container: HTMLDivElement;
let root: Root;

function Harness({
  initial,
  session = {},
  ...props
}: { initial: ActiveExercise[]; session?: Partial<ActiveWorkout> } & Record<string, unknown>) {
  const [exercises, setExercises] = useState(initial);
  h.apply = ({ id, ...fields }) =>
    setExercises((all) =>
      all.map((e) => ({
        ...e,
        exercise_sets: e.exercise_sets.map((s) => (s.id === id ? { ...s, ...fields } : s)),
      })),
    );
  return (
    <ProgramView
      workout={
        {
          id: "w",
          name: "Pecs",
          gym_location: "",
          created_at: "",
          exercises,
          ...session,
        } as ActiveWorkout
      }
      past={[]}
      history={historyOf(["Poulie", twice([20, 10])])}
      records={new Map([["name:poulie", 25]])}
      imageOf={() => null}
      startAt={null}
      busy={false}
      onPilot={onPilot}
      onFinish={onFinish}
      onCancel={() => undefined}
      onAddExercise={() => undefined}
      onOpenStats={() => undefined}
      onLeave={onLeave}
      {...props}
    />
  );
}

const start = (initial: ActiveExercise[], props: Write = {}) =>
  act(() => root.render(<Harness initial={initial} {...props} />));
const screenText = () => (document.body.textContent ?? "").replace(/[\u202f\u00a0]/g, " ");
const find = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (b) => b.getAttribute("aria-label") === label || b.textContent?.trim() === label,
  );
const button = (label: string) => {
  const target = find(label);
  if (!target) throw new Error(`« ${label} » introuvable dans : ${screenText()}`);
  return target;
};
const tap = (label: string) => act(async () => button(label).click());
/** Au clavier : le pavé lit aussi un vrai clavier. */
const type = (digits: string) => {
  for (const key of digits) {
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key })));
  }
};
const cards = () =>
  [...document.querySelectorAll("article")].map((card) => card.getAttribute("aria-label"));
const row = (name: string) => {
  const line = [...document.querySelectorAll("li")].find((li) => li.textContent?.includes(name));
  return line?.querySelector("button") as HTMLButtonElement;
};

const THREE = () => [
  exercise("Dips", [
    [0, 10, true],
    [0, 10, true],
  ]),
  exercise("Poulie", [
    [20, 11, true],
    [20, 10],
  ]),
  exercise("Presse", [
    [100, 8],
    [100, 8],
  ]),
];

beforeEach(() => {
  h.updates = [];
  h.added = [];
  h.removed = [];
  h.orders = [];
  h.gyms = [];
  h.goal = null;
  vi.clearAllMocks();
  restTimer.stop();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("ce que l'écran dit", () => {
  it("fait, en cours, à faire : une ligne chacun, et la carte de l'exercice en cours", () => {
    start(THREE());
    expect(screenText()).toContain("3 séries sur 6");
    expect(row("Dips").textContent).toContain("10 fois");
    expect(cards()).toEqual(["Poulie"]);
    expect(screenText()).toContain("Le 23 déc. : 20 × 10. Battu.");
    expect(row("Presse").textContent).toContain("2 × 8, 100 kg");
  });

  it("tant que l'historique n'est pas lu, rien ne prétend que c'est la première fois", () => {
    start(THREE(), { history: null });
    expect(screenText()).not.toContain("Première fois");
  });

  it("l'objectif battu se dit à la place de l'heure de fin", () => {
    h.goal = { beaten: true };
    start(THREE());
    expect(screenText()).toContain("3 séries sur 6, mieux que la dernière fois");
  });

  it("une séance vide : ajouter un exercice, ou s'en aller", async () => {
    start([]);
    expect(screenText()).toContain("Aucun exercice pour l'instant");
    expect(button("Ajouter un exercice")).toBeDefined();
    await tap("Aller sur l'accueil, la séance reste ouverte");
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});

describe("valider une série", () => {
  it("un toucher sur la série en or : écrite avec ce qu'elle propose, puis le repos", async () => {
    start(THREE());
    await tap("Valider la série 2 : 20 kg × 10");
    expect(h.updates).toEqual([{ id: "Poulie-2", completed: true }]);
    expect(restTimer.getDefaultFor("name:poulie")).toBe(60);
    // L'exercice est fini : le suivant s'ouvre, le repos y continue.
    expect(cards()).toEqual(["Presse"]);
    expect(screenText()).toContain("Repos");
    await tap("Passer le repos");
    expect(find("Passer le repos")).toBeUndefined();
  });

  it("la charge changée sur une série suit sur les suivantes", async () => {
    const history = historyOf(["Presse", [...twice([100, 8]), [100, 8]]]);
    const today: Row[] = [
      [110, 8, true],
      [100, 8],
      [100, 8],
    ];
    start([exercise("Presse", today)], { history });
    expect(button("Série 3 : 110 kg × 8. Modifier")).toBeDefined();
    await tap("Valider la série 2 : 110 kg × 8");
    expect(h.updates).toEqual([{ id: "Presse-2", weight: 110, completed: true }]);
  });

  it("la dernière série de la séance : aucun repos derrière, le bouton finit la séance", async () => {
    start([exercise("Presse", [[100, 8]])]);
    await tap("Valider la série 1 : 100 kg × 8");
    expect(find("Passer le repos")).toBeUndefined();
    await tap("Finir la séance");
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("une série sans chiffre ne se valide pas : elle se demande", async () => {
    start([exercise("Neuf", [[null, null]])]);
    await tap("Valider la série 1 : à noter");
    expect(h.updates).toEqual([]);
    await tap("Série faite");
    expect(screenText()).toContain("Combien de reps ?");
    type("12");
    await tap("OK");
    await tap("Série faite");
    expect(screenText()).toContain("Quelle charge ?");
    type("30");
    await tap("OK");
    await tap("Série faite");
    expect(h.updates).toEqual([{ id: "Neuf-1", reps: 12, weight: 30, completed: true }]);
  });

  it("un appui long ouvre ses chiffres sans la valider", () => {
    vi.useFakeTimers();
    start(THREE());
    const tile = button("Valider la série 2 : 20 kg × 10");
    act(() => {
      tile.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
      vi.advanceTimersByTime(500);
    });
    act(() => tile.click());
    expect(h.updates).toEqual([]);
    expect(find("Garder pour plus tard")).toBeDefined();
  });
});

describe("corriger une série", () => {
  it("une série faite : ses répétitions, ou « pas faite »", async () => {
    start(THREE());
    await tap("Série 1, faite : 20 kg × 11. Modifier");
    await tap("Une répétition de plus");
    await tap("C'est bon");
    await tap("Série 1, faite : 20 kg × 12. Modifier");
    await tap("Pas faite");
    expect(h.updates).toEqual([
      { id: "Poulie-1", reps: 12 },
      { id: "Poulie-1", completed: false },
    ]);
  });

  it("une série à venir se change sans être faite", async () => {
    start(THREE(), { startAt: "Presse" });
    await tap("Série 2 : 100 kg × 8. Modifier");
    await tap("Plus lourd");
    await tap("Garder pour plus tard");
    expect(h.updates).toEqual([{ id: "Presse-2", weight: 102.5 }]);
  });

  it("une saisie hors bornes n'est jamais écrite (INVARIANTS §2.4)", async () => {
    start(THREE());
    await tap("Série 1, faite : 20 kg × 11. Modifier");
    await tap("Charge : 20 kilos. Modifier");
    type("99999");
    expect(button("OK").disabled).toBe(true);
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" })));
    expect(h.updates).toEqual([]);
    expect(screenText()).toContain("Quelle charge ?");
  });

  it("passer au temps : des secondes, écrites comme une répétition tenue", async () => {
    start(THREE(), { startAt: "Presse" });
    await tap("Série 2 : 100 kg × 8. Modifier");
    await tap("Répétitions : 8. Modifier");
    await tap("Temps");
    type("45");
    await tap("OK");
    await tap("Garder pour plus tard");
    expect(h.updates).toEqual([{ id: "Presse-2", reps: 1, duration_seconds: 45 }]);
  });

  it("supprimer demande d'abord", async () => {
    start(THREE());
    await tap("Série 1, faite : 20 kg × 11. Modifier");
    await tap("Supprimer");
    expect(h.removed).toEqual([]);
    expect(screenText()).toContain("Supprimer la série 1 ?");
    const [, confirm] = [...document.querySelectorAll('[role="alertdialog"] button')];
    await act(async () => (confirm as HTMLButtonElement).click());
    expect(h.removed).toEqual(["Poulie-1"]);
  });

  it("une série de plus : comme la dernière, une seule par double toucher", async () => {
    start(THREE());
    await act(async () => {
      button("Ajouter une série").click();
      button("Ajouter une série").click();
    });
    expect(h.added).toEqual([{ exerciseId: "Poulie", setNumber: 3, reps: 10, weight: 20 }]);
  });
});

describe("passer d'un exercice à l'autre", () => {
  it("toucher un exercice à faire en fait l'exercice en cours, le gros bouton y mène", async () => {
    start(THREE());
    await tap("Reprendre la série 2");
    expect(onPilot).toHaveBeenLastCalledWith("Poulie");
    await act(async () => row("Presse").click());
    expect(cards()).toEqual(["Presse"]);
    expect(row("Poulie").textContent).toContain("1 série sur 2");
    await tap("Faire la série 1");
    expect(onPilot).toHaveBeenLastCalledWith("Presse");
  });

  it("un exercice fini se déplie en plus, et se replie", async () => {
    start(THREE());
    await act(async () => row("Dips").click());
    expect(cards()).toEqual(["Dips", "Poulie"]);
    await act(async () =>
      document.querySelector<HTMLButtonElement>('article [aria-expanded="true"]')?.click(),
    );
    expect(cards()).toEqual(["Poulie"]);
  });

  it("l'ordre se change au clavier sur la poignée, et depuis le menu", async () => {
    start([...THREE(), exercise("Pompes", [[0, 20]])]);
    act(() =>
      button("Déplacer : Presse").dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      ),
    );
    expect(h.orders).toEqual([["Dips", "Poulie", "Pompes", "Presse"]]);
    await tap("Options : Poulie");
    expect(screenText()).toContain("Record : 25 kg");
    await tap("Monter");
    expect(h.orders[1]).toEqual(["Poulie", "Dips", "Pompes", "Presse"]);
  });

  it("remettre les charges d'avant : les séries, et celles qui manquent", async () => {
    start([exercise("Poulie", [[15, 8]])]);
    await tap("Options : Poulie");
    await act(async () =>
      [...document.querySelectorAll("button")]
        .find((b) => b.textContent?.startsWith("Remettre les charges d'avant"))
        ?.click(),
    );
    expect(h.updates).toEqual([{ id: "Poulie-1", reps: 10, weight: 20 }]);
    expect(h.added).toEqual([{ exerciseId: "Poulie", setNumber: 2, reps: 10, weight: 20 }]);
  });

  it("enlever un exercice demande d'abord", async () => {
    start(THREE());
    await tap("Options : Poulie");
    await tap("Enlever l'exercice");
    expect(h.removed).toEqual([]);
    await tap("Enlever");
    expect(h.removed).toEqual([["Poulie"]]);
  });
});

describe("« … » de la séance", () => {
  const menuRow = (title: string) => {
    const rows = [...document.querySelectorAll<HTMLButtonElement>("button")];
    const found = rows.find((b) => b.textContent?.startsWith(title));
    if (!found) throw new Error(`« ${title} » introuvable dans : ${screenText()}`);
    return found;
  };

  it("les séances passées se lisent sans la fermer", async () => {
    const onOpenHistory = vi.fn();
    start(THREE(), { onOpenHistory });
    await tap("Menu séance");
    await act(async () => menuRow("Mes séances passées").click());
    expect(onOpenHistory).toHaveBeenCalledTimes(1);
  });

  it("la salle se dit en pleine séance", async () => {
    start(THREE());
    await tap("Menu séance");
    await act(async () => menuRow("Ajouter la salle").click());
    await tap("On Air");
    expect(h.gyms).toEqual([{ id: "w", gym: "On Air" }]);
  });

  it("une séance reprise dit quand, et ce qu'elle a duré sans la pause", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-30T15:10:00"), toFake: ["Date"] });
    const at = new Date("2026-12-30T15:00:00").toISOString();
    const created_at = new Date("2026-12-30T14:15:00").toISOString();
    start(THREE(), { session: { created_at, resumed: { at, minutes: 45 } } });
    await tap("Menu séance");
    expect(screenText()).toContain("Reprise à 15 h, 55 min de séance");
  });
});
