// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { makeWeekPlanView } from "@/components/fitness/plan/weekPlanTestFixtures";

/**
 * L'écran d'avant séance : ce que chaque bouton déclenche vraiment.
 * Ce qu'il dit, jour par jour, est testé dans `lib/fitness/pilotDay.test.ts`.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  view: null as unknown,
  workouts: [] as unknown[],
  launch: vi.fn(),
  navigate: vi.fn(),
}));
const BACK = {
  id: "dos",
  name: "Dos + Avant-bras",
  course_key: null,
  segments: [],
  exercises: [
    {
      id: "e1",
      name: "Tirage horizontal",
      position: 0,
      planned_sets: [
        { reps: 10, weight: 80 },
        { reps: 10, weight: 80 },
      ],
    },
  ],
};
const LAGREE = {
  id: "lagree",
  name: "Lagree",
  course_key: "lagree",
  segments: [],
  exercises: [],
};
vi.mock("@/hooks/useWeekPlanView", () => ({ useWeekPlanView: () => h.view }));
vi.mock("@/hooks/useWorkoutTemplates", () => ({
  useWorkoutTemplates: () => ({ data: [BACK, LAGREE] }),
}));
vi.mock("@/hooks/use-fitness", () => ({ useTrainingHistory: () => ({ data: h.workouts }) }));
vi.mock("@/hooks/useBodyTracking", () => ({ useBodyweightKg: () => 73 }));
vi.mock("@/hooks/useLaunchTemplate", () => ({
  useLaunchTemplate: () => ({ launch: h.launch, isPending: false }),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => h.navigate }));
vi.mock("@/components/fitness/plan/WeeklyPlanSheet", () => ({
  WeeklyPlanSheet: () => <div data-testid="plan" />,
}));
vi.mock("@/components/fitness/session/DoneSessionFlow", () => ({
  DoneSessionFlow: ({ target }: { target: unknown }) => (
    <div data-testid="deja-faite">{JSON.stringify(target)}</div>
  ),
}));

import { PilotDay } from "./PilotDay";

const onChooseOther = vi.fn();
let container: HTMLDivElement;
let root: Root;

/** Mercredi 30 (aujourd'hui) : dos ; jeudi : Lagree ; le reste libre. */
const PLAN = {
  3: { dayOfWeek: 3 as const, kind: "template" as const, templateId: "dos" },
  4: { dayOfWeek: 4 as const, kind: "template" as const, templateId: "lagree" },
};
type ViewOptions = Parameters<typeof makeWeekPlanView>[0];
const show = (options: ViewOptions = { plan: PLAN }) => {
  h.view = makeWeekPlanView(options);
  h.workouts = options?.workouts ?? [];
  act(() => root.render(<PilotDay onChooseOther={onChooseOther} />));
};
const button = (label: string) =>
  [...container.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === label || b.getAttribute("aria-label")?.startsWith(label),
  );
const tap = async (label: string) => {
  const target = button(label);
  if (!target) throw new Error(`« ${label} » introuvable dans : ${container.textContent}`);
  await act(async () => target.click());
};
const title = () => container.querySelector("h1")?.textContent;
const waiting = () => container.querySelector('[aria-label="Un instant"]');

beforeEach(() => {
  h.launch.mockReset().mockResolvedValue(true);
  h.navigate.mockReset();
  onChooseOther.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("PilotDay", () => {
  it("ouvre sur aujourd'hui : la séance, ses exercices avec leurs charges, « Commencer »", async () => {
    show();
    expect(title()).toBe("Dos + Avant-bras");
    expect(container.querySelector("li")?.textContent).toBe("Tirage horizontal2 × 1080 kg");
    await tap("Commencer");
    expect(h.launch).toHaveBeenCalledExactlyOnceWith(BACK);
  });

  it("démarrée : le bouton reste pris jusqu'à l'arrivée de la séance", async () => {
    show();
    await tap("Commencer");
    expect(waiting()).not.toBeNull();
    expect(button("Déjà faite ?")?.disabled).toBe(true);
  });

  it("le démarrage échoue : le bouton revient, on peut réessayer", async () => {
    h.launch.mockResolvedValueOnce(false);
    show();
    await tap("Commencer");
    expect(waiting()).toBeNull();
    await tap("Commencer");
    expect(h.launch).toHaveBeenCalledTimes(2);
  });

  it("« Déjà faite ? » ouvre la saisie de cette séance, à la date du jour", async () => {
    show();
    await tap("Déjà faite ?");
    expect(container.querySelector('[data-testid="deja-faite"]')?.textContent).toBe(
      JSON.stringify({ date: "2026-09-30", name: "Dos + Avant-bras", templateId: "dos" }),
    );
    expect(h.launch).not.toHaveBeenCalled();
  });

  it("toucher un jour de la semaine montre ce jour-là, sans rien lancer", async () => {
    show();
    await tap("Jeudi 1");
    expect(title()).toBe("Lagree");
    expect(button("Jeudi 1")?.getAttribute("aria-pressed")).toBe("true");
    await tap("Mercredi 30");
    expect(title()).toBe("Dos + Avant-bras");
    expect(h.launch).not.toHaveBeenCalled();
  });

  it("un cours s'enregistre sans ouvrir de séance : le bouton ne reste pas pris", async () => {
    show({ plan: PLAN, today: "2026-10-01" });
    await tap("J'y étais");
    expect(h.launch).toHaveBeenCalledExactlyOnceWith(LAGREE);
    expect(waiting()).toBeNull();
  });

  it("un jour déjà fait mène à sa relecture", async () => {
    const workout = {
      id: "w1",
      name: "Dos + Avant-bras",
      date: "2026-09-30",
      status: "completed",
      discipline: "muscu",
      duration_minutes: 58,
      exercises: [],
    };
    show({ plan: PLAN, workouts: [workout] });
    await tap("Revoir");
    expect(h.navigate).toHaveBeenCalledWith({ to: "/chroniques", search: { seance: "w1" } });
  });

  it("« Autre séance » et « Ma semaine » restent accessibles, même pendant le chargement", async () => {
    show({ isLoading: true });
    expect(title()).toBeUndefined();
    await tap("Autre séance");
    expect(onChooseOther).toHaveBeenCalledTimes(1);
    await tap("Ma semaine");
    expect(container.querySelector('[data-testid="plan"]')).not.toBeNull();
  });

  it("sans plan : le gros bouton sert à le faire", async () => {
    show({});
    await tap("Planifier ma semaine");
    expect(container.querySelector('[data-testid="plan"]')).not.toBeNull();
  });
});
