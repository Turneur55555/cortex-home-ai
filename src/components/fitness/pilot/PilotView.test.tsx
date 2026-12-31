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
vi.mock("@/hooks/useExerciseSuggestions", () => ({ useExerciseSuggestions: () => ({}) }));
vi.mock("@/lib/pwa/restChime", () => ({
  playRestChime: vi.fn(),
  playStartBeep: vi.fn(),
  primeRestChime: vi.fn(),
}));

import { PilotView } from "./PilotView";
import type { ActiveExercise, ActiveWorkout } from "@/hooks/use-fitness";
import { restTimer } from "@/hooks/useRestTimer";
import type { SourceWorkout } from "@/lib/fitness/doneSession";
import { indexExerciseHistory } from "@/lib/fitness/startingSets";
import { playRestChime, playStartBeep, primeRestChime } from "@/lib/pwa/restChime";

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

function Harness({
  initial,
  more,
  ...props
}: { initial: ActiveExercise[]; more?: Partial<ActiveWorkout> } & Record<string, unknown>) {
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
        {
          id: "w",
          name: "Dos",
          gym_location: "",
          created_at: "",
          ...more,
          exercises,
        } as ActiveWorkout
      }
      history={HISTORY}
      bodyweightKg={73}
      pictures={new Map()}
      busy={false}
      covered={false}
      recentExercises={[]}
      onFinish={onFinish}
      onClose={onClose}
      onAddExercise={() => undefined}
      onAddNamed={async () => undefined}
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
/** Au clavier : sous le pavé, les quatre choix du repos portent les mêmes chiffres. */
const type = (digits: string) => {
  for (const key of [...digits, "Enter"]) {
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key })));
  }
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
  vi.clearAllMocks();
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

  it("une durée au choix, retenue pour cet exercice", () => {
    start(TWO_EXERCISES());
    tap("Série faite");
    tap("Repos de 1 min");
    tap("Une autre durée");
    type("215");
    expect(screenText()).toContain("Repos de 2 min 15");
    expect(restTimer.getDefaultFor("name:tirage")).toBe(135);
  });
});

describe("PilotView — l'aller-retour avec la vue en liste", () => {
  it("reprend à l'exercice qu'on y a choisi, et y ramène", () => {
    const onReduce = vi.fn();
    start(TWO_EXERCISES(), { startAt: "Face pull", onReduce });
    expect(screenText()).toContain("Exercice 2 sur 2");
    tap("Voir toute la séance");
    tap("Vue en liste");
    expect(onReduce).toHaveBeenCalledWith("Face pull");
  });
});

describe("PilotView — un exercice au temps", () => {
  const held = (seconds: number) => ({ reps: 1, duration_seconds: seconds });
  const timed = (name: string, count: number, seconds: number, weight: number) => {
    const carry = exercise(
      name,
      Array.from({ length: count }, (): Row => [weight, 1]),
    );
    for (const set of carry.exercise_sets) Object.assign(set, held(seconds));
    return carry;
  };

  it("montre un temps, avance de cinq secondes, et demande le temps vraiment tenu", () => {
    start([timed("Farmer’s Carry", 2, 60, 24)]);
    expect(button("Temps : 1 min. Modifier")?.textContent).toBe("1:00min");
    tap("Cinq secondes de plus");
    tap("Série faite");
    expect(h.updates).toEqual([{ id: "Farmer’s Carry-1", completed: true, duration_seconds: 65 }]);
    expect(screenText()).toContain("Combien, en vrai ?");
    tap("1 min 10");
    expect(h.updates.at(-1)).toEqual({ id: "Farmer’s Carry-1", duration_seconds: 70 });
    // Les quatre choix ne bougent pas.
    expect(button("1 min")).toBeDefined();
    expect(button("1 min 10")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("une chaise jamais faite se demande au temps", () => {
    start([exercise("Chaise", [[20, null]])]);
    expect(screenText()).toContain("Démarre : le chrono compte pour toi.");
    tap("Série faite");
    expect(h.updates).toEqual([]);
    expect(screenText()).toContain("Combien de temps ?");
    tap("4");
    tap("5");
    tap("OK");
    tap("Série faite");
    expect(h.updates).toEqual([{ id: "Chaise-1", completed: true, ...held(45) }]);
  });

  it("n'importe quel exercice passe au temps depuis le pavé, et y reste", () => {
    start([
      exercise("Hack squat", [
        [60, 10],
        [60, 10],
      ]),
    ]);
    tap("Répétitions : 10. Modifier");
    tap("Temps");
    tap("3");
    tap("0");
    tap("OK");
    tap("Série faite");
    expect(h.updates).toEqual([{ id: "Hack squat-1", completed: true, ...held(30) }]);
    tap("Je repars");
    expect(button("Temps : 30 s. Modifier")).toBeDefined();
  });

  it("noté en répétitions par erreur : se corrige pendant le repos, dans les deux sens", () => {
    start([exercise("Chaise", [[20, 1]]), exercise("Face pull", [[27.5, 10]])]);
    tap("Série faite");
    tap("Autre");
    tap("Temps");
    type("45");
    expect(h.updates.at(-1)).toEqual({ id: "Chaise-1", duration_seconds: 45 });
    expect(button("45 s")?.getAttribute("aria-pressed")).toBe("true");
    tap("Autre");
    tap("Répétitions");
    type("12");
    expect(h.updates.at(-1)).toEqual({ id: "Chaise-1", reps: 12, duration_seconds: null });
  });
});

describe("PilotView — le chrono d'une série au temps", () => {
  const chaise = (seconds: number | null): ActiveExercise[] => {
    const exercises = [
      exercise("Chaise", [[20, seconds && 1]]),
      exercise("Face pull", [[27.5, 10]]),
    ];
    if (seconds) Object.assign(exercises[0].exercise_sets[0], { duration_seconds: seconds });
    return exercises;
  };

  it("les mains prises : départ, fin et repos s'enchaînent sans toucher l'écran", () => {
    start(chaise(45));
    tap("Démarrer");
    expect(primeRestChime).toHaveBeenCalledTimes(1);
    expect(screenText()).toContain("Mets-toi en place");
    wait(9);
    expect(playStartBeep).not.toHaveBeenCalled();
    wait(2);
    expect(playStartBeep).toHaveBeenCalledTimes(1);
    expect(screenText()).toContain("Tiens bon");
    expect(h.updates).toEqual([]);
    wait(45);
    expect(playRestChime).toHaveBeenCalledTimes(1);
    expect(h.updates).toEqual([{ id: "Chaise-1", completed: true }]);
    expect(screenText()).toContain("Repos, puis exercice 2");
    expect(button("45 s")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("lâcher avant la fin enregistre le temps tenu, et le repos propose toujours l'objectif", () => {
    start(chaise(45));
    tap("Démarrer");
    wait(1);
    tap("Je suis prêt");
    wait(32.5);
    tap("J'ai lâché");
    expect(h.updates).toEqual([{ id: "Chaise-1", completed: true, duration_seconds: 32 }]);
    expect(screenText()).toContain("Autre : 0:32");
    expect(button("45 s")).toBeDefined();
  });

  it("première fois, aucun temps prévu : le chrono compte jusqu'à ce qu'on lâche", () => {
    start(chaise(null));
    tap("Démarrer");
    wait(1);
    tap("Je suis prêt");
    wait(200);
    expect(h.updates).toEqual([]);
    tap("J'ai lâché");
    expect(h.updates).toEqual([
      { id: "Chaise-1", completed: true, reps: 1, duration_seconds: 200 },
    ]);
  });

  it("« Annuler » ramène à la série, rien n'est écrit", () => {
    start(chaise(45));
    tap("Démarrer");
    wait(1);
    tap("Annuler");
    wait(120);
    expect(h.updates).toEqual([]);
    expect(button("Temps : 45 s. Modifier")).toBeDefined();
  });

  it("l'écran figé pendant la série ne fausse pas le temps", () => {
    start(chaise(45));
    tap("Démarrer");
    wait(11);
    act(() => {
      vi.setSystemTime(Date.now() + 600_000);
      vi.advanceTimersByTime(300);
    });
    expect(h.updates).toEqual([{ id: "Chaise-1", completed: true }]);
  });

  it("un exercice en répétitions n'a pas de chrono", () => {
    start(TWO_EXERCISES());
    expect(button("Démarrer")).toBeUndefined();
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

  it("une feuille ouverte par-dessus : jamais de clôture toute seule", () => {
    start(lastSet(), { covered: true });
    tap("Série faite");
    wait(120);
    expect(onClose).not.toHaveBeenCalled();
    tap("Terminer");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // 31/12/2026 : trois séries d'épaules, un toucher de trop sur « Terminer », et la séance était close.
  const inRoute = () => lastSet(["2026-12-28T17:00:00Z", "2026-12-28T17:20:00Z"]);
  it.each([
    ["construite en route", inRoute(), {}],
    ["reprise après une fermeture par erreur", lastSet(), { resumed: { at: "", minutes: 12 } }],
  ])("séance %s : la suite d'abord, terminer passe par le récap", (_label, exercises, more) => {
    const onAddExercise = vi.fn();
    start(exercises, { more, onAddExercise });
    tap("Série faite");
    expect(screenText()).toContain("ensuite\u00a0?2 séries en 58 min");
    wait(120);
    tap("Exercice suivant");
    expect(onAddExercise).toHaveBeenCalledTimes(1);
    tap("Terminer la séance");
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("le doigt qui tapait encore « Série faite » ne termine rien", () => {
    const isReady = () => document.querySelector(".pointer-events-none") === null;
    start(lastSet());
    wait(1);
    expect(isReady()).toBe(true);
    tap("Série faite");
    wait(1);
    expect(isReady()).toBe(false);
    wait(0.3);
    expect(isReady()).toBe(true);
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
