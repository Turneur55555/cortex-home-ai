// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWeekPlanView } from "@/components/fitness/plan/weekPlanTestFixtures";
import { computeRecovery } from "@/lib/fitness/recovery";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  view: null as unknown,
  templates: [] as unknown[],
  workouts: [] as unknown[],
  launch: vi.fn(async () => true),
  start: vi.fn(),
  invoke: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: h.invoke } },
}));
vi.mock("sonner", () => ({ toast: { error: h.error } }));
vi.mock("@/hooks/useWeekPlanView", () => ({ useWeekPlanView: () => h.view }));
vi.mock("@/hooks/useWorkoutTemplates", () => ({
  useWorkoutTemplates: () => ({ data: h.templates }),
}));
vi.mock("@/hooks/use-fitness", () => ({
  useTrainingHistory: () => ({ data: h.workouts }),
  useStartWorkoutFromTemplate: () => ({ mutate: h.start, isPending: false }),
  useExerciseImageUrls: () => ({ data: new Map() }),
}));
vi.mock("@/hooks/useLaunchTemplate", () => ({
  useLaunchTemplate: () => ({ launch: h.launch, isPending: false }),
}));

import { CoachCards } from "./CoachCards";

const template = (id: string, name: string, exercise: string) => ({
  id,
  name,
  course_key: null,
  exercises: [
    {
      name: exercise,
      position: 0,
      exercise_reference_id: null,
      planned_sets: [1, 2, 3, 4].map(() => ({ reps: 10, weight: 60 })),
    },
  ],
});
const PECS = template("pecs", "Pecs A", "Développé couché barre");
const DOS = template("dos", "Dos A", "Rowing barre");
const JAMBES_DONE = {
  id: "w1",
  date: "2026-09-25",
  name: "Jambes du parc",
  status: "completed",
  discipline: "muscu",
  gym_location: "On Air",
  duration_minutes: 30,
  exercises: [
    {
      name: "Leg press",
      position: 0,
      image_path: null,
      exercise_reference_id: null,
      exercise_sets: [1, 2, 3].map((set_number) => ({
        set_number,
        reps: 8,
        weight: 100,
        completed: true,
      })),
    },
  ],
};

let container: HTMLDivElement;
let root: Root;
const onStarted = vi.fn();
const onClose = vi.fn();

const dialog = (label: string) =>
  document.body.querySelector<HTMLElement>(`[role="dialog"][aria-label="${label}"]`)!;
const buttons = (within: Element = dialog("Trois cartes")) => [
  ...within.querySelectorAll<HTMLButtonElement>("button"),
];
const button = (text: string, within?: Element) =>
  buttons(within).find((b) => (b.getAttribute("aria-label") ?? b.textContent)?.startsWith(text))!;
const click = async (target: HTMLElement) => {
  await act(async () => {
    target.click();
    await Promise.resolve();
  });
};
/** Les trois cartes, la grande d'abord. */
const names = () =>
  [...document.body.querySelectorAll<HTMLButtonElement>(".cut-card")].map((b) =>
    b.getAttribute("aria-label"),
  );
const advice = () => dialog("Trois cartes").querySelector("[aria-live]")!.textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-09-30T18:00:00") });
  h.templates = [PECS, DOS];
  h.workouts = [JAMBES_DONE];
  h.view = makeWeekPlanView({ templates: [], workouts: [] });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.clearAllMocks();
});

function show() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <CoachCards recoveryMap={computeRecovery([])} onStarted={onStarted} onClose={onClose} />
      </QueryClientProvider>,
    ),
  );
}

describe("Trois cartes", () => {
  it("trois séances ; en toucher une l'échange avec la grande, et le coach parle d'elle", async () => {
    show();
    const [star, second, third] = names();
    expect(star).toBe("Voir les exercices : Jambes du parc");
    expect(advice()).toContain(
      "Côté musculation, tes jambes n'ont travaillé qu'une fois en 2 mois",
    );
    await click(button(second!));
    expect(names()[0]).toBe(`Voir les exercices : ${second!.split(",")[0]}`);
    expect(names()[1]).toMatch(/^Jambes du parc, 30 min/);
    expect(names()[2]).toBe(third);
    expect(advice()).not.toContain("tes jambes");
  });

  it("« Repioche » en montre d'autres, puis revient aux premières", async () => {
    show();
    const first = names();
    await click(button("Repioche"));
    const others = names();
    expect(others).toHaveLength(3);
    expect(others).not.toEqual(first);
    await click(button("Repioche"));
    expect(names()).toEqual(first);
  });

  it("une séance sauvegardée se lance telle quelle", async () => {
    h.workouts = [];
    show();
    const card = names().find((name) => name?.startsWith("Pecs A,"));
    if (card) await click(button(card));
    expect(names()[0]).toBe("Voir les exercices : Pecs A");
    await click(button("Je joue celle-là"));
    expect(h.launch).toHaveBeenCalledWith(PECS);
    expect(onStarted).toHaveBeenCalledTimes(1);
    expect(h.start).not.toHaveBeenCalled();
  });

  it("une séance passée part avec ses séries, sa salle et ses charges", async () => {
    show();
    await click(button("Je joue celle-là"));
    expect(h.start).toHaveBeenCalledWith(
      {
        name: "Jambes du parc",
        gym_location: "On Air",
        exercises: [
          {
            name: "Leg press",
            image_path: null,
            exercise_reference_id: null,
            exercise_sets: [1, 2, 3].map((set_number) => ({ set_number, reps: 8, weight: 100 })),
          },
        ],
      },
      { onSuccess: onStarted },
    );
  });

  it("ses exercices se lisent avant de la jouer", async () => {
    show();
    await click(button("Voir les exercices"));
    const list = dialog("Jambes du parc");
    expect(list.textContent).toContain("1 exercice, 3 séries, environ 30 min");
    expect(list.textContent).toContain("Leg press3 × 8100 kg");
    await click(button("Je joue celle-là", list));
    expect(h.start).toHaveBeenCalledTimes(1);
  });

  it("« Sur mesure » : rien à composer sans muscle, puis la séance revient en première carte", async () => {
    h.invoke.mockResolvedValue({
      data: { name: "Poussée courte", exercises: [{ name: "Chest press", sets: 3, reps: 8 }] },
      error: null,
    });
    show();
    await click(button("Aucune ne va ?"));
    const sheet = dialog("Sur mesure");
    expect(button("Choisis au moins un muscle", sheet).disabled).toBe(true);
    await click(button("Pectoraux", sheet));
    await click(button("30 min", sheet));
    // À la maison, le matériel ne se demande pas.
    await click(button("Maison", sheet));
    expect(sheet.textContent).not.toContain("Avec quoi ?");
    await click(button("Compose ma séance", sheet));
    await vi.waitFor(() => expect(names()[0]).toBe("Voir les exercices : Poussée courte"));
    expect(h.invoke.mock.calls[0][1].body).toMatchObject({
      muscles: ["pectoraux"],
      duration_minutes: 30,
      equipment: "maison",
    });
    await click(button("Je joue celle-là"));
    expect(h.start.mock.calls[0][0]).toMatchObject({
      name: "Poussée courte",
      gym_location: "Maison",
    });
  });

  it("le coach ne répond pas : la feuille reste ouverte et le dit", async () => {
    h.invoke.mockResolvedValue({ data: null, error: new Error("Failed to fetch") });
    show();
    await click(button("Aucune ne va ?"));
    const sheet = dialog("Sur mesure");
    await click(button("Dos", sheet));
    await click(button("Compose ma séance", sheet));
    await vi.waitFor(() =>
      expect(h.error).toHaveBeenCalledWith(
        "Le coach n'a pas répondu. Vérifie ta connexion et réessaie.",
      ),
    );
    expect(dialog("Sur mesure")).not.toBeNull();
  });
});
