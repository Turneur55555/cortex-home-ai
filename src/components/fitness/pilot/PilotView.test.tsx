// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * Le Pilote, écran par écran : ce qu'il écrit, et ce qui s'enchaîne sans qu'on touche à rien.
 * La règle (quelle série, quoi proposer, quoi dire) est testée dans `lib/fitness/pilot.test.ts` ;
 * le minuteur est le vrai, avec une horloge simulée.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  updates: [] as Record<string, unknown>[],
  added: [] as Record<string, unknown>[],
  apply: (_write: Record<string, unknown>) => {},
  minutes: 58 as number | undefined,
}));
vi.mock("@/hooks/use-fitness", () => ({
  useUpdateExerciseSet: () => ({
    mutate: (write: Record<string, unknown>) => {
      h.updates.push(write);
      h.apply(write);
    },
  }),
  useAddExerciseSet: () => ({ mutate: (set: Record<string, unknown>) => h.added.push(set) }),
  useClosureDurationPreview: () => ({ data: h.minutes }),
}));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => "2026-12-28" }));
vi.mock("@/components/fitness/pilot/ExerciseStage", () => ({ ExerciseStage: () => null }));
vi.mock("@/lib/pwa/restChime", () => ({ playRestChime: vi.fn(), primeRestChime: vi.fn() }));

import { PilotView } from "./PilotView";
import type { ActiveExercise, ActiveWorkout } from "@/hooks/use-fitness";
import { restTimer } from "@/hooks/useRestTimer";
import type { SourceWorkout } from "@/lib/fitness/doneSession";
import { indexExerciseHistory } from "@/lib/fitness/startingSets";

type Row = [weight: number | null, reps: number | null, done?: boolean];

const exercise = (name: string, rows: Row[], created_at = "2026-12-28T17:00:00Z") =>
  ({
    id: name,
    name,
    created_at,
    exercise_sets: rows.map(([weight, reps, completed = false], index) => ({
      id: `${name}-${index + 1}`,
      set_number: index + 1,
      weight,
      reps,
      completed,
    })),
  }) as ActiveExercise;

const HISTORY = indexExerciseHistory([
  {
    id: "jeudi",
    date: "2026-12-24",
    name: "Dos",
    status: "completed",
    exercises: [
      {
        name: "Tirage",
        exercise_sets: [1, 2].map((set_number) => ({
          set_number,
          reps: 10,
          weight: 80,
          completed: true,
        })),
      },
    ],
  } satisfies SourceWorkout,
]);

const onClose = vi.fn();
const onFinish = vi.fn();
let container: HTMLDivElement;
let root: Root;

function Harness({ initial, ...props }: { initial: ActiveExercise[] } & Record<string, unknown>) {
  const [exercises, setExercises] = useState(initial);
  h.apply = ({ id, ...fields }) =>
    setExercises((all) =>
      all.map((e) => ({
        ...e,
        exercise_sets: e.exercise_sets.map((s) => (s.id === id ? { ...s, ...fields } : s)),
      })),
    );
  return (
    <PilotView
      workout={
        { id: "w", name: "Dos", gym_location: "", created_at: "", exercises } as ActiveWorkout
      }
      history={HISTORY}
      bodyweightKg={73}
      pictures={new Map()}
      openBlocks={0}
      busy={false}
      covered={false}
      onFinish={onFinish}
      onClose={onClose}
      onAddExercise={() => undefined}
      onOpenStats={() => undefined}
      onReduce={() => undefined}
      {...props}
    />
  );
}

const start = (initial: ActiveExercise[], props: Record<string, unknown> = {}) =>
  act(() => root.render(<Harness initial={initial} {...props} />));
const screenText = () => document.body.textContent ?? "";
const button = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.getAttribute("aria-label") === label || b.textContent?.trim() === label,
  );
const tap = (label: string) => {
  const target = button(label);
  if (!target) throw new Error(`« ${label} » introuvable dans : ${screenText()}`);
  act(() => target.click());
};
const wait = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));

const TWO_EXERCISES = () => [
  exercise("Tirage", [
    [80, 10],
    [80, 10],
  ]),
  exercise("Face pull", [[27.5, 10]]),
];

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T17:00:00Z") });
  localStorage.clear();
  restTimer.stop();
  h.updates = [];
  h.added = [];
  h.minutes = 58;
  onClose.mockClear();
  onFinish.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("PilotView — la série", () => {
  it("montre une seule série : l'exercice, la dernière fois, un objectif", () => {
    start(TWO_EXERCISES());
    expect(screenText()).toContain("Exercice 1 sur 2");
    expect(screenText()).toContain("Série 1 sur 2. Jeudi : 80 kg × 10");
    expect(screenText()).toContain("Vise 11 reps pour faire mieux.");
    expect(document.querySelector("section")?.textContent).not.toContain("Face pull");
  });

  it("« Série faite » n'écrit que ce qui a changé, puis le repos commence", () => {
    start(TWO_EXERCISES());
    tap("Plus lourd");
    tap("Série faite");
    expect(h.updates).toEqual([{ id: "Tirage-1", completed: true, weight: 82.5 }]);
    expect(screenText()).toContain("Repos, puis série 2 sur 2");
    // La charge montée suit sur la série suivante.
    expect(screenText()).toContain("82,5 kg");
  });

  it("une série sans charge connue la demande au lieu de l'inventer", () => {
    start([exercise("Hack squat", [[null, 10]])]);
    tap("Série faite");
    expect(h.updates).toEqual([]);
    expect(screenText()).toContain("Quelle charge ?");
    tap("6");
    tap("0");
    tap("OK");
    tap("Série faite");
    expect(h.updates).toEqual([{ id: "Hack squat-1", completed: true, weight: 60 }]);
  });
});

describe("PilotView — le repos", () => {
  it("à la fin du temps, la série suivante s'affiche toute seule", () => {
    start(TWO_EXERCISES());
    tap("Série faite");
    wait(59);
    expect(screenText()).toContain("Je repars");
    wait(2);
    expect(screenText()).toContain("Série 2 sur 2.");
    expect(screenText()).not.toContain("Je repars");
  });

  it("les reps vraiment faites corrigent la série validée, sans déplacer les choix", () => {
    start(TWO_EXERCISES());
    tap("Série faite");
    tap("11 répétitions");
    tap("12 répétitions");
    expect(h.updates.slice(1)).toEqual([
      { id: "Tirage-1", reps: 11 },
      { id: "Tirage-1", reps: 12 },
    ]);
    expect(button("9 répétitions")).toBeDefined();
    expect(button("12 répétitions")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("« Annuler » rend la série telle qu'elle a été validée", () => {
    start(TWO_EXERCISES());
    tap("Plus lourd");
    tap("Série faite");
    tap("11 répétitions");
    tap("Annuler");
    expect(h.updates.at(-1)).toEqual({ id: "Tirage-1", completed: false });
    expect(screenText()).toContain("Série 1 sur 2.");
    expect(button("Charge : 82,5 kilos. Modifier")).toBeDefined();
    expect(button("Répétitions : 11. Modifier")).toBeDefined();
  });

  it("rechargé en plein repos : on retrouve le repos, puis la bonne série", () => {
    start([
      exercise("Tirage", [
        [80, 10, true],
        [80, 10],
      ]),
      exercise("Face pull", [[27.5, 10]]),
    ]);
    act(() => restTimer.startForExercise("Tirage"));
    expect(screenText()).toContain("Repos, puis série 2 sur 2");
    tap("Je repars");
    expect(screenText()).toContain("Série 2 sur 2.");
  });

  it("machine prise : un autre exercice passe devant, le premier revient à la fin", () => {
    start(TWO_EXERCISES());
    tap("Voir toute la séance");
    const jump = [...document.querySelectorAll("li button")].find((b) =>
      b.textContent?.startsWith("Face pull"),
    ) as HTMLButtonElement;
    act(() => jump.click());
    expect(screenText()).toContain("Exercice 2 sur 2");
    tap("Série faite");
    expect(screenText()).toContain("Repos, puis exercice 1");
  });
});

describe("PilotView — la fin", () => {
  const lastSet = (
    created: [string, string] = ["2026-12-28T17:00:00Z", "2026-12-28T17:00:01Z"],
  ) => [
    exercise("Tirage", [[80, 10, true]], created[0]),
    exercise("Face pull", [[27.5, 10]], created[1]),
  ];

  it("dernière série : aucun repos, la séance se close seule avec la durée affichée", () => {
    start(lastSet());
    tap("Série faite");
    expect(screenText()).toContain("C'est fait");
    expect(screenText()).toContain("2 séries en 58 min");
    wait(19);
    expect(onClose).not.toHaveBeenCalled();
    wait(2);
    expect(onClose).toHaveBeenCalledExactlyOnceWith(58);
    // L'écran reste là (clôture refusée, réseau…) : une seule tentative.
    wait(120);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("un toucher repousse la clôture : on a le temps de corriger la dernière série", () => {
    start(lastSet());
    tap("Série faite");
    wait(15);
    act(() => {
      button("11 répétitions")?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      button("11 répétitions")?.click();
    });
    wait(15);
    expect(onClose).not.toHaveBeenCalled();
    wait(6);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("le téléphone reposé une heure n'allonge pas la séance", () => {
    start(lastSet());
    tap("Série faite");
    h.minutes = 118;
    wait(21);
    expect(onClose).toHaveBeenCalledExactlyOnceWith(58);
  });

  it.each([
    ["séance construite en route", lastSet(["2026-12-28T17:00:00Z", "2026-12-28T17:20:00Z"]), {}],
    ["blocs pas encore faits", lastSet(), { openBlocks: 1 }],
    ["une feuille ouverte par-dessus", lastSet(), { covered: true }],
  ])("%s : jamais de clôture toute seule", (_label, exercises, props) => {
    start(exercises, props);
    tap("Série faite");
    wait(120);
    expect(onClose).not.toHaveBeenCalled();
    tap("Terminer");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("tout coché en une minute : la durée est douteuse, « Terminer » passe par le récap", () => {
    h.minutes = 1;
    start([
      exercise("Tirage", [
        [80, 10, true],
        [80, 10, true],
      ]),
      exercise("Face pull", [[27.5, 10]]),
    ]);
    tap("Série faite");
    wait(60);
    expect(screenText()).toContain("Indiquer la durée");
    tap("Terminer");
    expect(onClose).not.toHaveBeenCalled();
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
