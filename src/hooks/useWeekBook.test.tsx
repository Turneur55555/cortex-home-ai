// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ReportWorkout } from "@/lib/fitness/weeklyReport";

/**
 * Le hook ne contient aucune règle (elle est dans `lib/fitness/weekBoard.ts`) : il
 * alimente la règle avec les séances, le plan et la date du jour. On vérifie qu'il attend
 * les deux lectures et qu'il transmet bien ses sources.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sources = vi.hoisted(() => ({
  workouts: { data: [] as unknown, isLoading: false },
  plan: { data: [] as unknown, isLoading: false },
  today: "2026-10-05", // lundi
}));

vi.mock("@/hooks/use-fitness", () => ({ useTrainingHistory: () => sources.workouts }));
vi.mock("@/hooks/useWeeklyPlan", () => ({ useWeeklyPlanRows: () => sources.plan }));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => sources.today }));

import { useWeekBook, useWeekReportTeaser } from "@/hooks/useWeekBook";

let container: HTMLDivElement;
let root: Root;
const seen = {} as {
  book: ReturnType<typeof useWeekBook>;
  teaser: ReturnType<typeof useWeekReportTeaser>;
};

function Probe() {
  seen.book = useWeekBook();
  seen.teaser = useWeekReportTeaser();
  return null;
}

// Variable intermédiaire : un littéral en ligne déclencherait la vérification des propriétés
// excédentaires contre l'intersection de types de `ReportWorkout.exercises`.
const SQUAT_SETS = [{ id: "s", set_number: 1, reps: 5, weight: 100, completed: true }];

const workout = (date: string): ReportWorkout => ({
  id: `w-${date}`,
  date,
  name: "Séance",
  status: "completed",
  discipline: "muscu",
  exercises: [
    {
      id: "e",
      name: "Squat",
      weight: null,
      sets: null,
      reps: null,
      exercise_sets: SQUAT_SETS,
    },
  ],
});

beforeEach(() => {
  sources.workouts = { data: [workout("2026-09-30")], isLoading: false };
  sources.plan = { data: [], isLoading: false };
  sources.today = "2026-10-05";
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const mount = () => act(() => root.render(<Probe />));

describe("useWeekBook et le bandeau de l'Accueil", () => {
  it("prêts quand les séances ET le plan sont lus", () => {
    mount();
    expect(seen.book.isLoading).toBe(false);
    expect(seen.teaser.isLoading).toBe(false);
  });

  it.each([
    ["les séances", () => (sources.workouts = { data: undefined, isLoading: true })],
    ["le plan", () => (sources.plan = { data: undefined, isLoading: true })],
  ])("pas prêts tant que %s ne sont pas lus", (_name, makeLoading) => {
    makeLoading();
    mount();
    expect(seen.book.isLoading).toBe(true);
    expect(seen.teaser.isLoading).toBe(true);
  });

  it("le livre va de la première séance à la semaine en cours", () => {
    mount();
    expect(seen.book.book.bars).toEqual([
      { weekStart: "2026-09-28", tonnageKg: 500, records: 0 },
      { weekStart: "2026-10-05", tonnageKg: 0, records: 0 },
    ]);
    expect(seen.book.book.defaultWeek).toBe("2026-09-28");
  });

  it("le bandeau utilise la date du jour de l'horloge locale, pas la sienne", () => {
    mount();
    expect(seen.teaser.teaser).toMatchObject({
      weekStart: "2026-09-28",
      title: "Ta semaine est prête",
    });
    sources.today = "2026-10-08"; // jeudi : plus de bandeau
    mount();
    expect(seen.teaser.teaser).toBeNull();
  });

  it("données absentes (undefined) : aucun plantage", () => {
    sources.workouts = { data: undefined, isLoading: false };
    sources.plan = { data: undefined, isLoading: false };
    mount();
    expect(seen.book.book.overall.progress.sessions).toBe(0);
    expect(seen.teaser.teaser).toBeNull();
  });
});
