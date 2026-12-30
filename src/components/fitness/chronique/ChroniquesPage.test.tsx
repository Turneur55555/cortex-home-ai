// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { TrainingSession } from "@/hooks/use-fitness";
import { buildWeekBook, type BoardWorkout } from "@/lib/fitness/weekBoard";
import type { ChroniquesRouting } from "@/lib/fitness/chroniquesRouting";

/**
 * « La semaine en grand » : ce que la page montre pour une semaine, pour tout depuis le départ, et ce
 * que déclenche chaque toucher. Les règles de calcul ont leurs tests (`weekBoard.test.ts`).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const state = vi.hoisted(() => ({ isLoading: false, book: null as unknown }));
vi.mock("@/hooks/useWeekBook", () => ({ useWeekBook: () => state }));
vi.mock("@/components/fitness/SeancesStageSwitch", () => ({ SeancesStageSwitch: () => null }));
vi.mock("@/components/week/WeekShare", () => ({ WeekShare: () => <p>Partager ma semaine</p> }));
vi.mock("@/components/profile/ClassRow", () => ({ ClassRow: () => <p>Ta classe</p> }));
vi.mock("@/components/fitness/ExerciseSheet", () => ({
  ExerciseSheet: ({ exerciseName }: { exerciseName: string }) => (
    <div data-testid="fiche">{exerciseName}</div>
  ),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

import { ChroniquesPage } from "./ChroniquesPage";
import { computePRs } from "@/utils/fitness/exercise-stats";

// Mercredi 07/10/2026 : la semaine 41 est en cours, la 40 et la 39 sont finies.
const TODAY = "2026-10-07";
let seq = 0;
function muscu(
  date: string,
  exercises: Array<[name: string, weight: number, sets: number]>,
  extra: Partial<BoardWorkout> = {},
): BoardWorkout {
  seq += 1;
  return {
    id: `w${seq}`,
    date,
    name: "Dos",
    status: "completed",
    discipline: "muscu",
    created_at: `${date}T17:00:00Z`,
    duration_minutes: 40,
    exercises: exercises.map(([name, weight, sets], e) => ({
      id: `w${seq}-${e}`,
      name,
      weight: null,
      sets: null,
      reps: null,
      exercise_sets: Array.from({ length: sets }, (_, i) => ({
        id: `w${seq}-${e}-${i}`,
        set_number: i + 1,
        reps: 10,
        weight,
        completed: true,
      })),
    })),
    ...extra,
  };
}

const ROWING = "Tirage horizontal assis poitrine";
let sessions: BoardWorkout[];
let routing: ChroniquesRouting & {
  onWeekChange: Mock<ChroniquesRouting["onWeekChange"]>;
  onOverallChange: Mock<ChroniquesRouting["onOverallChange"]>;
  onSessionOpen: Mock<ChroniquesRouting["onSessionOpen"]>;
};
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  seq = 0;
  sessions = [
    muscu("2026-09-21", [[ROWING, 60, 4]]),
    muscu("2026-09-28", [[ROWING, 70, 6]]),
    muscu("2026-10-01", [["Chest press", 50, 3]], { name: "Pecs" }),
    muscu("2026-10-01", [], { name: "Lagree", discipline: "guided", duration_minutes: 50 }),
    muscu("2026-10-05", [[ROWING, 70, 3]]),
  ];
  state.isLoading = false;
  routing = {
    week: undefined,
    overall: false,
    sessionId: undefined,
    onWeekChange: vi.fn<ChroniquesRouting["onWeekChange"]>(),
    onOverallChange: vi.fn<ChroniquesRouting["onOverallChange"]>(),
    onSessionOpen: vi.fn<ChroniquesRouting["onSessionOpen"]>(),
    onSessionClose: vi.fn(),
  };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const onOpenCatalog = vi.fn();
function show(over: Partial<ChroniquesRouting> = {}) {
  state.book = buildWeekBook({ workouts: sessions, planRows: [], today: TODAY });
  act(() =>
    root.render(
      <ChroniquesPage
        routing={{ ...routing, ...over }}
        stats={computePRs(sessions as TrainingSession[])}
        onOpenCatalog={onOpenCatalog}
      />,
    ),
  );
}
const text = () => (document.body.textContent ?? "").replace(/[\u00a0\u202f]/g, " ");
const facts = () =>
  [...container.querySelectorAll("dl > div")].map((fact) =>
    `${fact.querySelector("dd")!.textContent} ${fact.querySelector("dt")!.textContent}`.replace(
      /[\u00a0\u202f]/g,
      " ",
    ),
  );
const named = (name: string) =>
  [...document.body.querySelectorAll<HTMLElement>("button, a, [role=slider]")].find((element) =>
    (element.getAttribute("aria-label") ?? element.textContent ?? "").includes(name),
  );
const click = (name: string) => {
  const element = named(name);
  if (!element) throw new Error(`« ${name} » introuvable`);
  act(() => element.click());
};

describe("ChroniquesPage — une semaine", () => {
  it("la semaine demandée : son titre, ses dates, ses chiffres, ses records", () => {
    show({ week: "2026-09-28" });
    expect(container.querySelector("h1")?.textContent).toBe("Semaine 40");
    expect(text()).toContain("28 septembre au 4 octobre");
    expect(facts()).toEqual([
      "5,7 t soulevées",
      "9 séries",
      "2 h 10 à la salle",
      "+138 % vs semaine 39",
    ]);
    expect(text()).toContain("1 record battu");
  });

  it("la semaine en cours ne se compare pas à une semaine entière", () => {
    show({ week: "2026-10-05" });
    expect(facts().at(-1)).toBe("1 séance");
    expect(text()).not.toContain("vs semaine");
    expect(text()).toContain("Cette semaine");
  });

  it("les flèches vont à la semaine d'avant et d'après, et s'arrêtent aux bouts", () => {
    show({ week: "2026-09-28" });
    click("Semaine précédente");
    click("Semaine suivante");
    expect(routing.onWeekChange.mock.calls).toEqual([["2026-09-21"], ["2026-10-05"]]);
    show({ week: "2026-10-05" });
    expect((named("Semaine suivante") as HTMLButtonElement).disabled).toBe(true);
  });

  it("un jour à une séance l'ouvre ; un jour à deux demande laquelle", () => {
    show({ week: "2026-09-28" });
    click("lundi 28 septembre");
    expect(routing.onSessionOpen).toHaveBeenLastCalledWith("w2", "push");
    click("jeudi 1er octobre");
    expect(routing.onSessionOpen).toHaveBeenCalledTimes(1);
    const lagree = [...document.body.querySelectorAll("button")].filter(
      (button) => button.textContent?.startsWith("Lagree") && !button.getAttribute("aria-label"),
    );
    act(() => lagree[0].click());
    expect(routing.onSessionOpen).toHaveBeenLastCalledWith("w4", "push");
  });

  it("toucher une famille montre ses exercices de la semaine, un record ouvre sa fiche", () => {
    show({ week: "2026-09-28" });
    click("Pecs1,5 t");
    expect(text()).toContain("3 séries, jusqu'à 50 kg");
    const record = container.querySelector<HTMLElement>(
      '[aria-labelledby="records-battus"] button',
    );
    act(() => record!.click());
    expect(document.querySelector('[data-testid="fiche"]')?.textContent).toBe(ROWING);
  });

  it("une semaine sans séance le dit, sans rangée de zéros", () => {
    sessions = [muscu("2026-09-07", [[ROWING, 60, 4]]), muscu("2026-09-28", [[ROWING, 60, 4]])];
    show({ week: "2026-09-14" });
    expect(text()).toContain("Pas de séance cette semaine-là.");
    expect(facts()).toEqual([]);
  });

  it("une semaine de Lagree seul n'invente pas de musculation", () => {
    sessions = [
      muscu("2026-09-14", [[ROWING, 60, 4]]),
      muscu("2026-09-21", [], { name: "Lagree", discipline: "guided", duration_minutes: 50 }),
    ];
    show({ week: "2026-09-21" });
    expect(text()).toContain("Pas de musculation cette semaine-là.");
    expect(named("lundi 21 septembre : Lagree")).toBeDefined();
  });
});

describe("ChroniquesPage — tout depuis le départ", () => {
  it("les totaux, et la classe à la place du partage", () => {
    show({ overall: true });
    expect(container.querySelector("h1")?.textContent).toBe("Depuis septembre");
    expect(text()).toContain("3 semaines à la salle, 5 séances");
    expect(facts()).toEqual(["10 t soulevées", "16 séries", "4 h à la salle", "1 record"]);
    expect(text()).toContain("Ta classe");
    expect(text()).not.toContain("Partager ma semaine");
  });

  it("les deux onglets passent par l'URL", () => {
    show();
    click("Depuis septembre");
    expect(routing.onOverallChange).toHaveBeenCalledWith(true);
  });
});

describe("ChroniquesPage — les barres", () => {
  const slider = () => container.querySelector<HTMLElement>('[role="slider"]')!;
  const press = (key: string) =>
    act(() => {
      slider().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    });

  it("annoncent la semaine choisie et se pilotent au clavier", () => {
    show({ week: "2026-09-28" });
    expect(
      slider()
        .getAttribute("aria-valuetext")
        ?.replace(/[\u00a0\u202f]/g, " "),
    ).toBe("Semaine 40, 28 septembre au 4 octobre, 5,7 t, 1 record");
    press("ArrowLeft");
    press("End");
    expect(routing.onWeekChange.mock.calls).toEqual([["2026-09-21"], ["2026-10-05"]]);
  });

  it("le doigt choisit la barre qu'il touche, et suit en glissant", () => {
    show({ week: "2026-10-05" });
    slider().getBoundingClientRect = () => ({ left: 0, width: 300 }) as DOMRect;
    const point = (type: string, clientX: number) =>
      act(() => {
        slider().dispatchEvent(new MouseEvent(type, { clientX, bubbles: true }));
      });
    point("pointermove", 10); // sans appui : rien
    expect(routing.onWeekChange).not.toHaveBeenCalled();
    point("pointerdown", 150);
    point("pointermove", 10);
    point("pointerup", 10);
    point("pointermove", 150);
    expect(routing.onWeekChange.mock.calls).toEqual([["2026-09-28"], ["2026-09-21"]]);
  });
});

describe("ChroniquesPage — les bords", () => {
  it("aucune séance : une phrase, et le catalogue reste accessible", () => {
    sessions = [];
    show();
    expect(text()).toContain("Ta première séance terminée ouvrira tes Chroniques.");
    click("Tous les exercices");
    expect(onOpenCatalog).toHaveBeenCalledTimes(1);
  });

  it("pendant la lecture : un squelette, jamais « aucune séance »", () => {
    state.isLoading = true;
    show();
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(text()).not.toContain("première séance");
  });
});
