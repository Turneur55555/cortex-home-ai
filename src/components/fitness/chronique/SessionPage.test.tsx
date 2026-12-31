// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { TrainingSession } from "@/hooks/use-fitness";
import { buildCourseMetadata, COURSES } from "@/lib/fitness/courses";
import { computePRs } from "@/utils/fitness/exercise-stats";

/** La page d'une séance passée : que des faits, et toutes les actions qui n'existent que là. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const calls = vi.hoisted(() => ({
  remove: vi.fn(),
  rename: vi.fn(async () => undefined),
  deleteWorkout: vi.fn(),
  changeSet: vi.fn(),
  updateGym: vi.fn(),
  bodyWeight: 70 as number | null,
  analyses: new Set<string>(),
}));
vi.mock("@/hooks/use-fitness", () => ({
  useDeleteExercises: () => ({ mutate: calls.remove }),
  useExerciseImageUrls: () => ({ data: new Map() }),
  useUpdateWorkoutName: () => ({ mutateAsync: calls.rename }),
  useDeleteWorkout: () => ({ mutate: calls.deleteWorkout, isPending: false }),
  useUpdateWorkoutGym: () => ({ mutate: calls.updateGym }),
}));
vi.mock("@/hooks/usePastSession", () => ({
  useChangePastSet: () => ({ mutate: calls.changeSet, isPending: false }),
}));
vi.mock("@/hooks/useLatestBodyWeight", () => ({
  useLatestBodyWeight: () => ({ data: calls.bodyWeight }),
}));
vi.mock("@/hooks/useWorkoutAnalyses", () => ({
  useWorkoutAnalysisIndex: () => ({ data: calls.analyses }),
}));
const stub = vi.hoisted(() => (name: string) => ({
  [name]: () => <div data-testid={name} />,
}));
vi.mock("@/components/fitness/chronique/AddPastExercise", () => stub("AddPastExercise"));
vi.mock("@/components/fitness/ExerciseSheet", () => stub("ExerciseSheet"));
vi.mock("@/components/fitness/EditWorkoutScheduleModal", () => stub("EditWorkoutScheduleModal"));
vi.mock("@/components/fitness/StoredWorkoutAnalysisSheet", () =>
  stub("StoredWorkoutAnalysisSheet"),
);

import type { SessionGestures } from "./SessionActions";
import { SessionPage } from "./SessionPage";

const ROWING = "Tirage horizontal assis poitrine";
function session(
  id: string,
  date: string,
  exercises: Array<[name: string, weight: number | null, sets: number]>,
  extra: Record<string, unknown> = {},
) {
  return {
    id,
    date,
    name: "Dos",
    status: "completed",
    discipline: "muscu",
    created_at: `${date}T17:06:00Z`,
    duration_minutes: 35,
    gym_location: null,
    notes: null,
    metadata: null,
    exercises: exercises.map(([name, weight, sets], e) => ({
      id: `${id}-${e}`,
      name,
      weight: null,
      sets: null,
      reps: null,
      image_path: null,
      position: e,
      muscle_groups: null,
      exercise_sets: Array.from({ length: sets }, (_, i) => ({
        id: `${id}-${e}-${i}`,
        set_number: i + 1,
        reps: 10,
        weight,
        completed: true,
      })),
    })),
    ...extra,
  } as unknown as TrainingSession;
}

const gestures = {
  onResume: vi.fn(),
  onShare: vi.fn(),
  onRepeatLive: vi.fn(),
  onSaveAsTemplate: vi.fn(),
  onLogAgain: vi.fn(),
};
const onBack = vi.fn();
const onOpen = vi.fn();
const onDeleted = vi.fn();
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.clearAllMocks();
  calls.analyses = new Set();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function show(
  workout: TrainingSession,
  others: TrainingSession[] = [],
  allowed: SessionGestures = gestures,
) {
  const workouts = [...others, workout].sort((a, b) => b.date.localeCompare(a.date));
  act(() =>
    root.render(
      <SessionPage
        workout={workout}
        workouts={workouts}
        stats={computePRs(workouts)}
        gestures={allowed}
        onBack={onBack}
        onOpen={onOpen}
        onDeleted={onDeleted}
      />,
    ),
  );
}
const plain = (raw: string | null) => (raw ?? "").replace(/[\u00a0\u202f]/g, " ");
const text = () => plain(document.body.textContent);
const button = (name: string) => {
  const found = [...document.body.querySelectorAll("button")].find((element) =>
    plain(element.getAttribute("aria-label") ?? element.textContent).includes(name),
  );
  if (!found) throw new Error(`« ${name} » introuvable`);
  return found;
};
const click = (name: string) => act(() => button(name).click());
/** Déplie l'exercice de rang `index` : ses séries apparaissent. */
const openExercise = (index = 0) =>
  act(() => container.querySelectorAll<HTMLElement>("[aria-expanded]")[index].click());

describe("SessionPage — une séance de musculation", () => {
  const before = session("w1", "2026-10-01", [[ROWING, 72.5, 3]]);
  const now = session("w2", "2026-10-08", [
    [ROWING, 77.5, 3],
    ["Face pull câble", 20, 2],
  ]);

  it("date, titre, chiffres, records et exercices, à la française", () => {
    show(now, [before]);
    expect(text()).toContain("jeudi 8 octobre");
    expect(container.querySelector("h1")?.textContent).toBe("Dos");
    expect(text()).toContain("soulevées2,7 t");
    expect(text()).toContain("séries5");
    expect(text()).toContain("à la salle35 min");
    expect(text()).toContain("1 record battu");
    expect(text()).toContain("72,577,5kg");
    expect(text()).not.toMatch(/\d\.\d/);
    expect(text()).toContain("2 exercices");
  });

  it("toucher un exercice montre ses séries, sa fiche et de quoi le retirer", () => {
    show(now, [before]);
    openExercise();
    expect(text()).toContain("10 × 77,5 kg");
    click("Voir la fiche");
    expect(document.querySelector('[data-testid="ExerciseSheet"]')).not.toBeNull();
    click("Retirer");
    expect(calls.remove).not.toHaveBeenCalled(); // d'abord la question
    expect(text()).toContain("Ses 3 séries seront effacées");
    const confirm = [...document.body.querySelectorAll("button")].filter(
      (element) => element.textContent === "Retirer",
    );
    act(() => confirm.at(-1)!.click());
    expect(calls.remove).toHaveBeenCalledWith(["w2-0"]);
  });

  it("les séances du même nom se comparent, et s'ouvrent d'un toucher", () => {
    show(now, [before]);
    expect(text()).toContain("Tes séances « Dos »");
    expect(text()).toContain("25 % de plus que la fois d'avant");
    click("01/10 : 2,2 t");
    expect(onOpen).toHaveBeenCalledWith("w1");
  });

  it("précédente et suivante suivent les dates, sans séance en cours", () => {
    const live = session("w9", "2026-10-09", [[ROWING, 60, 1]], { status: "active" });
    show(now, [before, live]);
    click("Séance précédente");
    expect(onOpen).toHaveBeenCalledWith("w1");
    expect(() => button("Séance suivante")).toThrow();
  });
});

describe("SessionPage — rien d'inventé", () => {
  it("une séance sans exercice le dit, sans chiffres ni corps vides", () => {
    show(session("w1", "2026-08-03", [], { duration_minutes: null }));
    expect(text()).toContain("Aucun exercice enregistré pour cette séance");
    expect(container.querySelector("dl")).toBeNull();
    expect(container.querySelector("svg.rbh")).toBeNull();
  });

  it("une durée impossible (600 min) n'est jamais affichée", () => {
    show(session("w1", "2026-10-08", [[ROWING, 60, 3]], { duration_minutes: 600 }));
    expect(text()).not.toContain("à la salle");
    expect(text()).not.toContain("10 h");
  });

  it("une séance notée après coup n'a pas d'heure", () => {
    show(session("w1", "2026-10-08", [[ROWING, 60, 3]], { created_at: "2026-10-12T09:15:00Z" }));
    expect(text()).toContain("jeudi 8 octobre");
    expect(text()).not.toMatch(/\d+ h \d\d/);
  });

  it("la salle inconnue s'ajoute d'un toucher, la salle connue est nommée", () => {
    show(session("w1", "2026-10-08", [[ROWING, 60, 3]], { gym_location: "Salle inconnue" }));
    expect(text()).not.toContain("Salle inconnue");
    click("Ajouter la salle");
    click("On Air");
    expect(calls.updateGym).toHaveBeenCalledWith({ id: "w1", gym: "On Air" });
    show(session("w1", "2026-10-08", [[ROWING, 60, 3]], { gym_location: "Keep Cool" }));
    expect(text()).toContain("Keep Cool");
    expect(() => button("Ajouter la salle")).toThrow();
  });

  it("un exercice prévu et pas fait n'y est pas (28/12/2026 : 20 séries affichées, 17 faites)", () => {
    const planned = { id: "w1-9", name: "Hack squat", exercise_sets: [] };
    const day = session("w1", "2026-10-08", [[ROWING, 60, 3]]);
    show({ ...day, exercises: [...day.exercises, planned as never] });
    expect(text()).toContain("1 exercice");
    expect(text()).toContain("séries3");
    expect(text()).not.toContain("Hack squat");
  });
});

describe("SessionPage — corriger ce qui a été noté", () => {
  const day = () =>
    session("w1", "2026-10-08", [
      [ROWING, 60, 3],
      ["Face pull câble", 20, 1],
    ]);
  /** Le pavé, une touche après l'autre : le nom exact, « 6 » se lit aussi dans « 60 kg ». */
  const type = (...keys: string[]) =>
    keys.forEach((key) => {
      const all = [...document.body.querySelectorAll("button")];
      const found = all.find((b) => (b.getAttribute("aria-label") ?? b.textContent) === key);
      act(() => found!.click());
    });

  it("toucher une série ouvre ses deux chiffres : la charge se corrige au pavé", () => {
    show(day());
    openExercise();
    click("Série 2 : 60 kg × 10. Corriger");
    expect(text()).toContain("Série 2 sur 3");
    type("6", "2", "Virgule", "5");
    click("Enregistrer");
    expect(calls.changeSet).toHaveBeenCalledWith(
      {
        exerciseId: "w1-0",
        setId: "w1-0-1",
        rank: 1,
        values: { reps: 10, weight: 62.5 },
      },
      expect.anything(),
    );
  });

  it("« + » ajoute une série après la dernière, pré-remplie comme elle", () => {
    show(day());
    openExercise();
    click("Ajouter une série");
    expect(text()).toContain("Nouvelle série");
    click("Enregistrer");
    expect(calls.changeSet).toHaveBeenCalledWith(
      {
        exerciseId: "w1-0",
        setId: null,
        rank: 3,
        values: { reps: 10, weight: 60 },
      },
      expect.anything(),
    );
  });

  it("supprimer une série demande d'abord ; la seule emmène son exercice, et c'est dit", () => {
    show(day());
    openExercise(1);
    click("Série 1 : 20 kg × 10. Corriger");
    click("Supprimer cette série");
    expect(calls.changeSet).not.toHaveBeenCalled();
    expect(text()).toContain("« Face pull câble » quitte la séance avec elle");
    const confirm = [...document.body.querySelectorAll("button")].filter(
      (element) => element.textContent === "Supprimer",
    );
    act(() => confirm.at(-1)!.click());
    expect(calls.changeSet).toHaveBeenCalledWith(
      { exerciseId: "w1-1", setId: "w1-1-0", rank: 0, values: null },
      expect.anything(),
    );
  });

  it("un exercice oublié s'ajoute, même à une séance vide", () => {
    show(session("w1", "2026-10-08", []));
    click("Ajouter un exercice");
    expect(document.querySelector('[data-testid="AddPastExercise"]')).not.toBeNull();
  });
});

describe("SessionPage — un cours", () => {
  const lagree = session("c1", "2026-10-06", [], {
    name: "Lagree",
    discipline: "guided",
    duration_minutes: 50,
    metadata: buildCourseMetadata(COURSES.lagree),
  });

  it("sa durée et ses zones, sans exercices ni copie en séance", () => {
    show(lagree);
    expect(text()).toContain("Durée50 min");
    expect(text()).toContain("Zones ciblées");
    expect(text()).not.toContain("Ajouter un exercice");
    click("Options de la séance");
    expect(text()).toContain("Renommer");
    expect(text()).not.toContain("Refaire en direct");
    expect(text()).not.toContain("Partager la séance");
    expect(text()).not.toContain("la salle");
  });
});

describe("SessionPage — « … »", () => {
  const workout = session("w1", "2026-10-08", [[ROWING, 60, 3]]);

  it.each([
    ["Reprendre la séance", gestures.onResume],
    ["Partager la séance", gestures.onShare],
    ["Refaire en direct", gestures.onRepeatLive],
    ["En faire un modèle", gestures.onSaveAsTemplate],
    ["La noter après coup", gestures.onLogAgain],
  ])("%s", (name, action) => {
    show(workout);
    click("Options de la séance");
    click(name);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("ce qui n'est pas possible en ce moment n'est pas proposé", () => {
    show(workout, [], { ...gestures, onResume: null, onRepeatLive: null, onLogAgain: null });
    click("Options de la séance");
    expect(text()).toContain("Partager la séance");
    expect(text()).toContain("En faire un modèle");
    expect(text()).not.toContain("Reprendre la séance");
    expect(text()).not.toContain("Refaire en direct");
    expect(text()).not.toContain("La noter après coup");
  });

  it("la salle se change aussi d'ici", () => {
    show(session("w1", "2026-10-08", [[ROWING, 60, 3]], { gym_location: "Keep Cool" }));
    click("Options de la séance");
    click("Changer la salle");
    click("On Air");
    expect(calls.updateGym).toHaveBeenCalledWith({ id: "w1", gym: "On Air" });
  });

  it("supprimer demande, puis prévient quand c'est fait", () => {
    show(workout);
    click("Options de la séance");
    click("Supprimer la séance");
    expect(calls.deleteWorkout).not.toHaveBeenCalled();
    const confirm = [...document.body.querySelectorAll("button")].filter(
      (element) => element.textContent === "Supprimer",
    );
    act(() => confirm.at(-1)!.click());
    const [id, { onSuccess }] = calls.deleteWorkout.mock.calls[0];
    expect(id).toBe("w1");
    onSuccess();
    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it("le bilan n'est proposé que s'il existe", () => {
    show(workout);
    click("Options de la séance");
    expect(text()).not.toContain("Revoir le bilan");
    calls.analyses = new Set(["w1"]);
    show(workout);
    click("Revoir le bilan");
    expect(document.querySelector('[data-testid="StoredWorkoutAnalysisSheet"]')).not.toBeNull();
  });

  it("retour", () => {
    show(workout);
    click("Retour aux Chroniques");
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
