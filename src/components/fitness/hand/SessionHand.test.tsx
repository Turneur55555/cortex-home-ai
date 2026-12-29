// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWeekPlanView } from "@/components/fitness/plan/weekPlanTestFixtures";
import { HOLD_MS } from "./useCardDrag";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const template = (id: string, name: string, sets: number[], course_key: string | null = null) => ({
  id,
  name,
  icon: "Dumbbell",
  color: "primary",
  course_key,
  created_at: "2026-09-01T00:00:00Z",
  updated_at: "2026-09-01T00:00:00Z",
  exercises: sets.map((default_sets, i) => ({
    name: i % 2 ? "Curl barre" : "Rowing barre",
    default_sets,
  })),
});
const h = vi.hoisted(() => ({
  view: null as unknown,
  templates: [] as unknown[],
  workouts: [] as unknown[],
  setDay: vi.fn(),
  launch: vi.fn(async () => true),
  remove: vi.fn(),
  duplicate: vi.fn(),
}));
vi.mock("@/hooks/useWeekPlanView", () => ({ useWeekPlanView: () => h.view }));
vi.mock("@/hooks/useWeeklyPlan", () => ({
  useSetPlanDay: () => ({ mutate: h.setDay, isPending: false }),
}));
vi.mock("@/hooks/useWorkoutTemplates", () => ({
  useWorkoutTemplates: () => ({ data: h.templates, isLoading: false }),
  useDeleteWorkoutTemplates: () => ({ mutate: h.remove, isPending: false }),
  useDuplicateWorkoutTemplate: () => ({ mutate: h.duplicate, isPending: false }),
}));
vi.mock("@/hooks/use-fitness", () => ({ useTrainingHistory: () => ({ data: h.workouts }) }));
vi.mock("@/hooks/useLaunchTemplate", () => ({
  useLaunchTemplate: () => ({ launch: h.launch, isPending: false }),
}));
vi.mock("@/components/fitness/StartWorkoutSheet", () => ({
  StartWorkoutSheet: () => <div data-testid="free" />,
}));
vi.mock("@/components/fitness/templates/TemplateEditorSheet", () => ({
  TemplateEditorSheet: ({ template: edited }: { template?: { name: string } }) => (
    <div data-testid="editor">{edited?.name ?? "nouvelle"}</div>
  ),
}));

import { SessionHand } from "./SessionHand";

const DOS = template("dos", "Dos A", [4, 4]);
const EPAULES = template("ep", "Épaules A", [3, 3]);
const BRAS = template("bras", "Bras", [3]);
const LAGREE = template("lagree", "Lagree", [], "lagree");
const DONE = {
  id: "w1",
  name: "Dos A",
  date: "2026-09-28",
  status: "completed",
  discipline: "muscu",
  duration_minutes: 35,
  metadata: {},
  exercises: [{ name: "Rowing barre", sets: 4 }],
};

let container: HTMLDivElement;
let root: Root;
const onStarted = vi.fn();
const onCoach = vi.fn();

function show(plan: Parameters<typeof makeWeekPlanView>[0] = {}) {
  h.view = makeWeekPlanView({ templates: [DOS, EPAULES, BRAS, LAGREE], workouts: [DONE], ...plan });
  act(() =>
    root.render(<SessionHand onClose={() => undefined} onStarted={onStarted} onCoach={onCoach} />),
  );
}
const buttons = () => [...document.body.querySelectorAll<HTMLButtonElement>("button")];
const named = (text: string) => buttons().find((b) => b.textContent?.trim().startsWith(text));
const labelled = (label: string) =>
  buttons().find((b) => b.getAttribute("aria-label")?.startsWith(label));
const card = (name: string) =>
  [...document.body.querySelectorAll<HTMLButtonElement>("li > button")].find((b) =>
    b.textContent?.includes(name),
  );
const click = async (el: Element | undefined) => {
  if (!el) throw new Error("élément introuvable");
  await act(async () => (el as HTMLElement).click());
};
const pointer = (target: EventTarget, type: string, x: number, y: number) =>
  act(() => {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
    target.dispatchEvent(Object.assign(event, { pointerId: 1 }));
  });

beforeEach(() => {
  vi.clearAllMocks();
  h.templates = [DOS, EPAULES, BRAS, LAGREE];
  h.workouts = [DONE];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  vi.useRealTimers();
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("lancer", () => {
  it("toucher une carte lance la séance et la montre", async () => {
    show();
    await click(card("Dos A"));
    expect(h.launch).toHaveBeenCalledWith(DOS);
    expect(onStarted).toHaveBeenCalledTimes(1);
  });

  it("un cours se note sans quitter l'écran, une fois par jour", async () => {
    show();
    await click(card("Lagree"));
    expect(h.launch).toHaveBeenCalledWith(LAGREE);
    expect(onStarted).not.toHaveBeenCalled();

    h.workouts = [
      DONE,
      { ...DONE, id: "w2", name: "Lagree", date: "2026-09-30", metadata: { course: "lagree" } },
    ];
    show();
    await click(card("Lagree"));
    expect(h.launch).toHaveBeenCalledTimes(1);
  });

  it("séance libre, coach et nouvelle séance sauvegardée", async () => {
    show();
    await click(named("Coach"));
    expect(onCoach).toHaveBeenCalledTimes(1);
    await click(named("Séance libre"));
    expect(document.querySelector('[data-testid="free"]')).not.toBeNull();
    await click(labelled("Nouvelle séance"));
    expect(document.querySelector('[data-testid="editor"]')?.textContent).toBe("nouvelle");
  });
});

describe("programmer", () => {
  it("garder le doigt sur une carte et la lâcher sur un jour l'y programme, sans la lancer", async () => {
    vi.useFakeTimers();
    show();
    const friday = document.querySelector<HTMLElement>('[data-plan-day="5"]')!;
    friday.getBoundingClientRect = () => new DOMRect(200, 60, 40, 90);
    const dos = card("Dos A")!;
    pointer(dos, "pointerdown", 80, 400);
    act(() => vi.advanceTimersByTime(HOLD_MS));
    pointer(window, "pointermove", 215, 100);
    pointer(window, "pointerup", 215, 100);
    await click(dos);
    expect(h.setDay.mock.calls[0][0]).toEqual({
      dayOfWeek: 5,
      input: { kind: "template", templateId: "dos" },
    });
    expect(h.launch).not.toHaveBeenCalled();
  });

  it("faire défiler la page ne soulève aucune carte", () => {
    vi.useFakeTimers();
    show();
    pointer(card("Dos A")!, "pointerdown", 80, 400);
    pointer(window, "pointermove", 82, 360);
    act(() => vi.advanceTimersByTime(HOLD_MS));
    pointer(window, "pointerup", 215, 100);
    expect(h.setDay).not.toHaveBeenCalled();
  });

  it("sans glisser : le menu d'une carte, puis le jour", async () => {
    show();
    await click(labelled("Actions — Épaules A"));
    await click(named("Programmer un jour"));
    await click(named("Jeudi"));
    expect(h.setDay.mock.calls[0][0]).toEqual({
      dayOfWeek: 4,
      input: { kind: "template", templateId: "ep" },
    });
  });
});

describe("toucher un jour", () => {
  it("une séance ou le repos s'enregistrent aussitôt", async () => {
    show();
    await click(labelled("Mercredi"));
    const sheet = document.querySelector('[role="dialog"][aria-label="Mercredi"]')!;
    await click(
      [...sheet.querySelectorAll("button")].find((b) => b.textContent?.includes("Dos A")),
    );
    expect(h.setDay.mock.calls[0][0]).toEqual({
      dayOfWeek: 3,
      input: { kind: "template", templateId: "dos" },
    });
    await click(named("Jour de repos"));
    expect(h.setDay.mock.calls[1][0]).toEqual({ dayOfWeek: 3, input: { kind: "rest" } });
    expect(named("Laisser libre")).toBeUndefined();
  });

  it("des muscles ne s'enregistrent qu'à la validation", async () => {
    show();
    await click(labelled("Vendredi"));
    expect(named("Enregistrer")).toBeUndefined();
    await click(named("Pectoraux"));
    await click(named("Jambes"));
    expect(h.setDay).not.toHaveBeenCalled();
    await click(named("Enregistrer"));
    expect(h.setDay.mock.calls[0][0]).toEqual({
      dayOfWeek: 5,
      input: { kind: "muscles", groups: ["pecs", "jambes"] },
    });
  });

  it("un jour réglé se libère : il envoie null", async () => {
    show({ plan: { 6: { dayOfWeek: 6, kind: "rest" } } });
    await click(labelled("Samedi"));
    await click(named("Laisser libre"));
    expect(h.setDay.mock.calls[0][0]).toEqual({ dayOfWeek: 6, input: null });
  });

  it("séances pas encore lues : ne prétend pas qu'il n'y en a aucune", async () => {
    show({ templates: null });
    await click(labelled("Mercredi"));
    expect(document.body.textContent).not.toContain("Aucune séance sauvegardée");
  });
});

describe("ranger", () => {
  it("« Tout effacer » demande, nomme, puis efface seulement les séances jamais jouées", async () => {
    show();
    await click(named("Tout effacer"));
    const dialog = document.querySelector('[role="alertdialog"]')!;
    expect(dialog.textContent).toContain("Bras, Épaules A");
    expect(h.remove).not.toHaveBeenCalled();
    await click([...dialog.querySelectorAll("button")].at(-1));
    expect(h.remove.mock.calls[0][0]).toEqual(["bras", "ep"]);
  });

  it("modifier et dupliquer, depuis le menu", async () => {
    show();
    await click(labelled("Actions — Dos A"));
    await click(named("Dupliquer"));
    expect(h.duplicate).toHaveBeenCalledWith(DOS);
    await click(labelled("Actions — Dos A"));
    await click(named("Modifier"));
    expect(document.querySelector('[data-testid="editor"]')?.textContent).toBe("Dos A");
  });
});
