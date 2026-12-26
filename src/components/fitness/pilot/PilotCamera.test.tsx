// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * La caméra dans le Pilote : quand elle s'allume, ce qu'elle écrit, quand elle s'éteint. Le compte
 * lui-même est testé dans `lib/fitness/camera/`, l'appareil dans `hooks/useBodyCamera.test.tsx`.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Reader = Parameters<typeof import("@/lib/camera/readSet").readSet>[0];

const h = vi.hoisted(() => ({
  updates: [] as Record<string, unknown>[],
  apply: (_write: Record<string, unknown>) => {},
  wanted: false,
  turnOff: (_reason: string | null) => {},
  reader: null as Reader | null,
  track: { enabled: true },
  suggest: { mutate: vi.fn(), data: undefined as unknown, isPending: false, error: null },
  toast: vi.fn(),
  canFilm: true,
}));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/hooks/use-fitness", () => ({
  useUpdateExerciseSet: () => ({
    mutate: (write: Record<string, unknown>) => {
      h.updates.push(write);
      h.apply(write);
    },
  }),
  useAddExerciseSet: () => ({ mutate: vi.fn() }),
  useClosureDurationPreview: () => ({ data: 58 }),
}));
vi.mock("@/hooks/useBodyCamera", () => {
  const on = { stream: { getVideoTracks: () => [h.track] }, detector: {} };
  const off = { stream: null, detector: null };
  return {
    canFilm: () => h.canFilm,
    useBodyCamera: (wanted: boolean, onOff: typeof h.turnOff) => {
      h.wanted = wanted;
      h.turnOff = onOff;
      return wanted ? on : off;
    },
  };
});
vi.mock("@/lib/camera/readSet", () => ({
  readSet: (reader: Reader) => {
    h.reader = reader;
    return { strip: () => "data:image/jpeg;base64,AAAA", stop: () => (h.reader = null) };
  },
}));
vi.mock("@/hooks/useExerciseSuggestions", () => ({ useExerciseSuggestions: () => h.suggest }));
vi.mock("@/components/fitness/ExercisePickerSheet", () => ({
  ExercisePickerSheet: ({ onSelect }: { onSelect: (picked: { name: string }) => void }) => (
    <button onClick={() => onSelect({ name: "Rowing barre" })}>Rowing de la liste</button>
  ),
}));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => "2026-12-28" }));
vi.mock("@/components/fitness/pilot/ExerciseStage", () => ({ ExerciseStage: () => null }));
vi.mock("@/lib/pwa/restChime", () => ({
  playRestChime: vi.fn(),
  playStartBeep: vi.fn(),
  playRepTick: vi.fn(),
  playSetChime: vi.fn(),
  primeRestChime: vi.fn(),
}));

import { PilotView } from "./PilotView";
import type { ActiveExercise, ActiveWorkout } from "@/hooks/use-fitness";
import { restTimer } from "@/hooks/useRestTimer";
import { playRepTick, playSetChime, primeRestChime } from "@/lib/pwa/restChime";

const exercise = (name: string, sets: number, weight: number | null = 80) =>
  ({
    id: name,
    name,
    created_at: "2026-12-28T17:00:00Z",
    exercise_sets: Array.from({ length: sets }, (_, index) => ({
      id: `${name}-${index + 1}`,
      set_number: index + 1,
      weight,
      reps: 10,
      completed: false,
    })),
  }) as ActiveExercise;

let container: HTMLDivElement;
let root: Root;
const onAddNamed = vi.fn(async (_name: string): Promise<unknown> => undefined);

function Session({ initial }: { initial: ActiveExercise[] }) {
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
      history={new Map()}
      bodyweightKg={73}
      pictures={new Map()}
      openBlocks={0}
      busy={false}
      covered={false}
      recentExercises={[{ name: "Curl haltères", lastSets: 3, lastReps: 10, lastWeight: 12 }]}
      onFinish={() => undefined}
      onClose={() => undefined}
      onAddExercise={() => undefined}
      onAddNamed={async (name) => {
        await onAddNamed(name);
        setExercises((all) => [...all, exercise(name, 2)]);
      }}
      onOpenStats={() => undefined}
      onReduce={() => undefined}
    />
  );
}

const start = (...initial: ActiveExercise[]) =>
  act(() => root.render(<Session initial={initial} />));
const screenText = () => document.body.textContent ?? "";
const button = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.getAttribute("aria-label") === label || b.textContent?.trim() === label,
  );
const tap = (label: string) => {
  const target = button(label);
  if (!target) throw new Error(`« ${label} » introuvable dans : ${screenText()}`);
  return act(async () => target.click());
};
const see = (reading: Partial<Parameters<Reader["onReading"]>[0]>) =>
  act(() =>
    h.reader!.onReading({ reps: 0, visible: true, secondsLeft: null, finished: false, ...reading }),
  );

beforeEach(() => {
  localStorage.clear();
  restTimer.stop();
  h.updates = [];
  h.track.enabled = true;
  h.canFilm = true;
  h.suggest.data = undefined;
  vi.clearAllMocks();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const CAMERA = "Compter avec la caméra";

describe("la caméra du Pilote — quand le joueur le décide", () => {
  it("éteinte en arrivant ; un toucher l'allume, pour cet exercice", async () => {
    start(exercise("Tirage horizontal", 3), exercise("Face pull", 2));
    expect(h.wanted).toBe(false);
    await tap(CAMERA);
    expect(h.wanted).toBe(true);
    // Le son se prépare dans le toucher : iOS le refuse à tout autre moment.
    expect(primeRestChime).toHaveBeenCalledTimes(1);
    expect(screenText()).toContain("Série 1 sur 3 · 80 kg");
    await tap("Couper");
    expect(h.wanted).toBe(false);
    expect(button("Une répétition de plus")).toBeDefined();
  });

  it("changer d'exercice l'éteint, et elle ne se rallume pas toute seule", async () => {
    start(exercise("Tirage horizontal", 1), exercise("Face pull", 2));
    await tap(CAMERA);
    await tap("Série faite");
    expect(h.wanted).toBe(false);
    await tap("Annuler");
    expect(screenText()).toContain("Exercice 1 sur 2");
    expect(h.wanted).toBe(false);
  });

  it.each([
    ["un exercice qu'elle ne sait pas compter", "Curl poignet haltères", true],
    ["un appareil sans caméra", "Tirage horizontal", false],
  ])("%s : rien ne la propose", (_label, name, canFilm) => {
    h.canFilm = canFilm;
    start(exercise(name, 2));
    expect(button(CAMERA)).toBeUndefined();
  });

  it("une série au temps ne se compte pas : elle se tient", () => {
    const held = exercise("Tirage horizontal", 2);
    for (const set of held.exercise_sets) Object.assign(set, { reps: 1, duration_seconds: 45 });
    start(held);
    expect(button(CAMERA)).toBeUndefined();
  });

  it("elle s'éteint d'elle-même : l'écran habituel revient, avec la raison", async () => {
    start(exercise("Tirage horizontal", 2));
    await tap(CAMERA);
    act(() => h.turnOff("Caméra refusée."));
    expect(h.wanted).toBe(false);
    expect(h.toast).toHaveBeenCalledExactlyOnceWith("Caméra refusée.");
    expect(button(CAMERA)).toBeDefined();
  });
});

describe("la caméra du Pilote — la série", () => {
  it("le compte s'affiche, et chaque répétition s'entend ; la dixième, plus aigu", async () => {
    start(exercise("Tirage horizontal", 2));
    await tap(CAMERA);
    expect(screenText()).toContain("Je me prépare");
    see({});
    expect(screenText()).toContain("Vas-y, je compte");
    see({ reps: 9 });
    expect(document.querySelector("[role=status]")?.textContent).toBe("9sur 10");
    see({ reps: 10 });
    expect(vi.mocked(playRepTick).mock.calls).toEqual([[false], [true]]);
    see({ reps: 10, secondsLeft: 2 });
    expect(screenText()).toContain("Série finie dans 2");
    see({ reps: 10, visible: false });
    expect(screenText()).toContain("Je ne te vois pas");
  });

  it("finie : validée avec les répétitions vues, corrigeables pendant le repos", async () => {
    start(exercise("Tirage horizontal", 2));
    await tap(CAMERA);
    see({ reps: 12, finished: true, secondsLeft: 0 });
    expect(h.updates).toEqual([{ id: "Tirage horizontal-1", completed: true, reps: 12 }]);
    expect(playSetChime).toHaveBeenCalledTimes(1);
    expect(screenText()).toContain("Repos, puis série 2 sur 2");
    // Les choix se placent autour du compte : une erreur d'une répétition se corrige d'un toucher.
    expect(button("12 répétitions")?.getAttribute("aria-pressed")).toBe("true");
    expect(button("11 répétitions")).toBeDefined();
  });

  it("moins que prévu : les choix entourent le compte, pas ce qui était prévu", async () => {
    start(exercise("Tirage horizontal", 2));
    await tap(CAMERA);
    see({ reps: 7, finished: true });
    expect(button("7 répétitions")?.getAttribute("aria-pressed")).toBe("true");
    expect(button("6 répétitions")).toBeDefined();
    expect(button("8 répétitions")).toBeDefined();
  });

  it("pendant le repos elle ne filme plus, puis reprend à la série suivante", async () => {
    start(exercise("Tirage horizontal", 2));
    await tap(CAMERA);
    see({ reps: 10, finished: true });
    expect(h.track.enabled).toBe(false);
    expect(h.reader).toBeNull();
    await tap("Je repars");
    expect(h.track.enabled).toBe(true);
    expect(screenText()).toContain("Série 2 sur 2");
    expect(document.querySelector("[role=status]")?.textContent).not.toContain("10");
  });

  it("on la coupe aussi pendant le repos", async () => {
    start(exercise("Tirage horizontal", 2));
    await tap(CAMERA);
    see({ reps: 10, finished: true });
    await tap("Couper la caméra");
    expect(h.wanted).toBe(false);
    expect(button("Couper la caméra")).toBeUndefined();
  });

  it("« Série faite » sans rien de compté : ce qui était prévu, jamais zéro", async () => {
    start(exercise("Tirage horizontal", 2));
    await tap(CAMERA);
    await tap("Série faite");
    expect(h.updates).toEqual([{ id: "Tirage horizontal-1", completed: true }]);
  });

  it("charge inconnue : elle est demandée, le compte attend", async () => {
    start(exercise("Tirage horizontal", 2, null));
    await tap(CAMERA);
    see({ reps: 9, finished: true });
    expect(h.updates).toEqual([]);
    expect(screenText()).toContain("Quelle charge ?");
    await tap("6");
    await tap("0");
    await tap("OK");
    await tap("Série faite");
    expect(h.updates).toEqual([
      { id: "Tirage horizontal-1", completed: true, reps: 9, weight: 60 },
    ]);
  });
});

describe("la caméra du Pilote — reconnaître l'exercice", () => {
  const TROIS = ["Rowing haltère unilatéral", "Rowing barre", "Face pull"].map((name) => ({
    name,
    group: "Dos",
    confidence: 0.5,
  }));

  it("aucune image ne part tant que le joueur ne l'a pas demandé", async () => {
    start(exercise("Tirage horizontal", 2), exercise("Face pull", 1));
    await tap(CAMERA);
    see({ reps: 10 });
    expect(h.suggest.mutate).not.toHaveBeenCalled();
    await tap("Un autre exercice ?");
    expect(h.suggest.mutate).toHaveBeenCalledExactlyOnceWith({
      strip: "data:image/jpeg;base64,AAAA",
      practised: ["Tirage horizontal", "Face pull", "Curl haltères"],
    });
  });

  it("pendant qu'il choisit, la série prévue ne se valide pas dans son dos", async () => {
    start(exercise("Tirage horizontal", 2));
    await tap(CAMERA);
    see({});
    await tap("Un autre exercice ?");
    see({ reps: 10, finished: true });
    expect(h.updates).toEqual([]);
  });

  it("un exercice nouveau s'ajoute à la séance, et la caméra le suit", async () => {
    h.suggest.data = TROIS;
    start(exercise("Tirage horizontal", 2));
    await tap(CAMERA);
    see({});
    await tap("Un autre exercice ?");
    expect(document.querySelectorAll("li button")).toHaveLength(3);
    await tap("Rowing barreDos");
    expect(onAddNamed).toHaveBeenCalledExactlyOnceWith("Rowing barre");
    expect(document.querySelector("h1")?.textContent).toBe("Rowing barre");
    expect(h.wanted).toBe(true);
  });

  it("un exercice déjà au programme : on y va, sans doublon", async () => {
    h.suggest.data = TROIS;
    start(exercise("Tirage horizontal", 2), exercise("Face pull", 1));
    await tap(CAMERA);
    see({});
    await tap("Un autre exercice ?");
    await tap("Face pullDos");
    expect(onAddNamed).not.toHaveBeenCalled();
    expect(document.querySelector("h1")?.textContent).toBe("Face pull");
  });

  it("aucun des trois : la liste complète mène au même endroit", async () => {
    h.suggest.data = TROIS;
    start(exercise("Tirage horizontal", 2));
    await tap(CAMERA);
    see({});
    await tap("Un autre exercice ?");
    await tap("Chercher dans la liste");
    await tap("Rowing de la liste");
    expect(document.querySelector("h1")?.textContent).toBe("Rowing barre");
  });

  it("l'ajout échoue : rien ne change, et rien ne s'allume plus tard", async () => {
    h.suggest.data = TROIS;
    onAddNamed.mockRejectedValueOnce(new Error("réseau"));
    start(exercise("Tirage horizontal", 2));
    await tap(CAMERA);
    see({});
    await tap("Un autre exercice ?");
    await tap("Rowing barreDos");
    expect(document.querySelector("h1")?.textContent).toBe("Tirage horizontal");
  });
});
