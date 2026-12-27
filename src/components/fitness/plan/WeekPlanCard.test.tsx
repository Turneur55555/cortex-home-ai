// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { buildCourseMetadata, COURSES } from "@/lib/fitness/courses";
import { TEST_TODAY, makeWeekPlanView } from "./weekPlanTestFixtures";

/**
 * La semaine sur l'Accueil, en une seule carte : séances, cours, série de jours, et la suite une fois
 * la journée finie.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const holder = vi.hoisted(() => ({
  view: null as unknown,
  streak: 0,
  workouts: [] as unknown[],
  templates: [] as unknown[],
  launch: vi.fn(async (_template: unknown) => true),
}));

vi.mock("@/hooks/useWeekPlanView", () => ({ useWeekPlanView: () => holder.view }));
vi.mock("@/hooks/useActivityStreak", () => ({
  useActivityStreak: () => ({ current: holder.streak, isLoading: false }),
}));
vi.mock("@/hooks/use-fitness", () => ({ useWorkouts: () => ({ data: holder.workouts }) }));
vi.mock("@/hooks/useWorkoutTemplates", () => ({
  useWorkoutTemplates: () => ({ data: holder.templates }),
}));
vi.mock("@/hooks/useLaunchTemplate", () => ({
  useLaunchTemplate: () => ({ launch: holder.launch, isPending: false }),
}));
// L'éditeur a son propre fichier de test : ici, un marqueur suffit à savoir qu'il s'ouvre.
vi.mock("@/components/fitness/plan/WeeklyPlanSheet", () => ({
  WeeklyPlanSheet: ({ onClose }: { onClose: () => void }) => (
    <div data-testid="plan-sheet">
      <button type="button" onClick={onClose}>
        fermer
      </button>
    </div>
  ),
}));

import { WeekPlanCard } from "./WeekPlanCard";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Object.assign(holder, { streak: 0, workouts: [], templates: [] });
  holder.launch.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function show(view: ReturnType<typeof makeWeekPlanView>) {
  holder.view = view;
  act(() => root.render(<WeekPlanCard />));
}

const sheet = () => container.querySelector('[data-testid="plan-sheet"]');
const edit = () => container.querySelector('button[aria-label="Modifier ma semaine"]');
const click = (el: Element | null) => {
  if (!el) throw new Error("élément introuvable");
  act(() => (el as HTMLElement).click());
};

const day = (n: 1 | 2 | 3 | 4 | 5 | 6 | 7) => ({ dayOfWeek: n });
const session = (id: string, date: string) => ({
  id,
  date,
  status: "completed",
  discipline: "muscu",
});

describe("WeekPlanCard", () => {
  it("sans plan ni cours : rien (la Carte du jour s'en charge)", () => {
    show(makeWeekPlanView());
    expect(container.innerHTML).toBe("");
  });

  it("pendant le chargement, sa place est tenue : rien ne saute dessous", () => {
    show(makeWeekPlanView({ isLoading: true }));
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  describe("avec un plan", () => {
    const plan = {
      1: { ...day(1), kind: "muscles" as const, groups: ["dos" as const] },
      2: { ...day(2), kind: "muscles" as const, groups: ["epaules" as const] },
      3: { ...day(3), kind: "muscles" as const, groups: ["jambes" as const] },
      4: { ...day(4), kind: "rest" as const },
      5: { ...day(5), kind: "muscles" as const, groups: ["pecs" as const] },
    };

    it("montre la semaine", () => {
      show(makeWeekPlanView({ plan }));
      expect(container.querySelectorAll("ol li")).toHaveLength(7);
      expect(container.textContent).toContain("Ton rythme");
    });

    it("annonce la progression : « 1 / 4 faites »", () => {
      show(makeWeekPlanView({ plan, workouts: [session("a", "2026-09-28")] }));
      expect(container.textContent).toContain("1 / 4 faites");
    });

    it("une séance un jour libre est un bonus, jamais comptée dans les « faites »", () => {
      show(makeWeekPlanView({ plan, workouts: [session("a", "2026-10-03")] })); // samedi, libre
      expect(container.textContent).toContain("0 / 4 faites");
      expect(container.textContent).toContain("Bonus");
    });

    it("une semaine de repos le dit, au lieu d'afficher « 0 / 0 faites »", () => {
      show(
        makeWeekPlanView({
          plan: { 1: { ...day(1), kind: "rest" }, 2: { ...day(2), kind: "rest" } },
        }),
      );
      expect(container.textContent).toContain("Semaine de repos");
      expect(container.textContent).not.toContain("0 / 0");
    });

    it("le crayon ouvre l'éditeur, qui se referme", () => {
      show(makeWeekPlanView({ plan }));
      click(edit());
      expect(sheet()).not.toBeNull();
      click(sheet()!.querySelector("button"));
      expect(sheet()).toBeNull();
    });

    it("la suite s'affiche quand la journée est finie, jamais avant", () => {
      show(makeWeekPlanView({ plan }));
      expect(container.textContent).not.toContain("Ensuite");
      show(makeWeekPlanView({ plan, workouts: [session("a", TEST_TODAY)] }));
      expect(container.textContent).toContain("Ensuite vendredi : Pectoraux");
    });

    it.each([
      [6, "6 jours d'activité d'affilée"],
      [1, undefined],
      [0, undefined], // hors ligne, la requête vaut 0 : jamais un faux « 0 »
    ])("série de %i jour(s) : la flamme n'apparaît qu'à partir de 2", (days, label) => {
      holder.streak = days;
      show(makeWeekPlanView({ plan }));
      const flame = container.querySelector('[role="img"]');
      expect(flame?.getAttribute("aria-label")).toBe(label);
    });

    it("repère aujourd'hui dans la bande", () => {
      show(makeWeekPlanView({ plan, today: TEST_TODAY }));
      const current = container.querySelector('li[aria-current="date"]');
      expect(current?.getAttribute("aria-label")).toContain("Mercredi");
    });
  });

  describe("les cours", () => {
    const template = { id: "t", name: "Lagree", course_key: "lagree" };
    const course = (date: string) => ({
      id: date,
      date,
      status: "completed",
      metadata: buildCourseMetadata(COURSES.lagree),
    });
    const restDay = { 1: { ...day(1), kind: "rest" as const } };
    const restWednesday = { 3: { ...day(3), kind: "rest" as const } };
    const button = () => container.querySelector('button[aria-label^="J\'y étais"]');

    it("« J'y étais » note le cours d'un toucher", () => {
      Object.assign(holder, { templates: [template], workouts: [course("2026-09-28")] });
      show(makeWeekPlanView({ plan: restDay }));
      expect(container.textContent).toContain("Lagree 1 / 2 cette semaine");
      click(button());
      expect(holder.launch).toHaveBeenCalledExactlyOnceWith(template);
    });

    it("deux touchers rapprochés ne notent qu'un cours", () => {
      holder.templates = [template];
      show(makeWeekPlanView({ plan: restDay }));
      act(() => {
        (button() as HTMLElement).click();
        (button() as HTMLElement).click();
      });
      expect(holder.launch).toHaveBeenCalledTimes(1);
    });

    it("un cours déjà noté aujourd'hui : plus de bouton jusqu'au lendemain", () => {
      Object.assign(holder, { templates: [template], workouts: [course(TEST_TODAY)] });
      show(makeWeekPlanView({ plan: restDay }));
      expect(container.textContent).toContain("Lagree 1 / 2 cette semaine");
      expect(button()).toBeNull();
    });

    it("tous faits : un simple rappel, plus rien à toucher", () => {
      Object.assign(holder, {
        templates: [template],
        workouts: [course("2026-09-28"), course("2026-09-29")],
      });
      show(makeWeekPlanView({ plan: restDay }));
      expect(container.textContent).toContain("Lagree 2 / 2");
      expect(button()).toBeNull();
    });

    it("journée finie : la suite reste affichée à côté du cours à noter", () => {
      holder.templates = [template];
      show(
        makeWeekPlanView({
          plan: { ...restWednesday, 5: { ...day(5), kind: "muscles", groups: ["pecs"] } },
        }),
      );
      expect(container.textContent).toContain("Ensuite vendredi : Pectoraux");
      expect(container.textContent).toContain("Lagree 0 / 2 cette semaine");
      expect(button()).not.toBeNull();
    });

    it("sans modèle de cours ni cours cette semaine : la carte n'en parle pas", () => {
      holder.templates = [{ id: "m", name: "Dos", course_key: null }];
      show(makeWeekPlanView({ plan: restDay }));
      expect(container.textContent).not.toMatch(/cours|Lagree/);
    });

    it("des cours mais aucun plan : la semaine s'affiche quand même", () => {
      holder.workouts = [course("2026-09-28")];
      show(makeWeekPlanView());
      expect(container.textContent).toContain("Lagree 1 / 2");
    });
  });
});
