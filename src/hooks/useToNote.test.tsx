// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * L'Accueil ne réclame rien avant d'avoir entendu le serveur : l'appareil ne sait d'abord que ce qu'on y a noté
 * (30/12/2026, « Mardi 29 : rien de noté » sur l'ordinateur, alors que le dîner était noté sur l'iPhone).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({ here: [] as unknown, journal: {} as object, body: {} as object }));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => "2026-12-30" }));
vi.mock("@/hooks/useNutritionData", () => ({ useNutrition: () => ({ data: h.here }) }));
vi.mock("@/hooks/useNutritionDayClosures", () => ({ useClosedNutritionDates: () => new Set() }));
vi.mock("@/hooks/useNutritionHabits", () => ({
  useNutritionHabitsHistory: () => h.journal,
  useNutritionHabits: () => ({ habitualMeals: {} }),
}));
vi.mock("@/hooks/useBodyTracking", () => ({ useBodyMeasurements: () => h.body }));

import { useToNote, type ToNote } from "./useToNote";

const LUNCH = { date: "2026-12-29", meal: "dejeuner" };
const DINNER = { date: "2026-12-29", meal: "diner" };
const answered = (data: unknown) => ({ data, isFetched: true, fetchStatus: "idle" });
const coming = { data: undefined, isFetched: false, fetchStatus: "fetching" };
const offline = { data: undefined, isFetched: false, fetchStatus: "paused" };
const weighed = (date: string) => [{ id: "1", date, weight: 75, created_at: `${date}T08:00:00Z` }];

let root: Root;
let toNote: ToNote;
function Home() {
  toNote = useToNote();
  return null;
}
const look = () => {
  act(() => root.render(<Home />));
  return toNote;
};
beforeEach(() => {
  h.here = [LUNCH];
  h.journal = answered([LUNCH]);
  h.body = answered(weighed("2026-12-30"));
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

describe("le dîner d'hier", () => {
  it("manquant ici et au serveur : on le demande", () => {
    expect(look().dinner).toBe(true);
  });
  it("noté sur un autre appareil : jamais « rien de noté », même avant de l'avoir reçu ici", () => {
    h.journal = coming;
    expect(look().dinner).toBe(false);
    h.journal = answered([DINNER, LUNCH]);
    expect(look().dinner).toBe(false);
  });
  it("noté ici et pas encore parti : rien à demander", () => {
    h.here = [LUNCH, DINNER];
    expect(look().dinner).toBe(false);
  });
  it("hors connexion, l'appareil fait foi", () => {
    h.journal = offline;
    expect(look().dinner).toBe(true);
  });
});

describe("la pesée", () => {
  it("la dernière connue ici date, mais la balance a pu envoyer la sienne : on attend", () => {
    const old = weighed("2026-12-20");
    h.body = { data: old, isFetched: false, fetchStatus: "fetching" };
    expect(look().weighIn).toBeNull();
    h.body = answered(old);
    expect(look().weighIn).toEqual({ lastWeightKg: 75, daysSince: 10 });
  });
});
