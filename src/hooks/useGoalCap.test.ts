// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SanteFacts } from "@/hooks/useSanteFacts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const holder = vi.hoisted(() => ({
  measures: { data: undefined as unknown },
  changes: { data: undefined as unknown, isLoading: false },
}));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => "2026-04-06" }));
vi.mock("@/hooks/useBodyTracking", () => ({ useBodyMeasurements: () => holder.measures }));
vi.mock("@/hooks/useNutritionGoals", () => ({ useCalorieChanges: () => holder.changes }));

import { useGoalCap } from "./useGoalCap";

const LOADED = { goal: false, body: false, profile: false, workouts: false };
const facts = (over: object = {}) =>
  ({
    physicalGoal: {
      goal: "fat_loss",
      startedAt: "2026-03-02",
      startingWeightKg: 90,
      trajectory: { weeklyTargetChangeKg: -0.5 },
    },
    // La dépense observée (2 000) suit les pesées ; la dépense modélisée (2 700) ne les connaît pas.
    energy: { tdee: { totalKcal: 2712 }, calibration: { adaptiveTdeeKcal: 2000 } },
    calories: { goal: 2000 },
    loading: LOADED,
    ...over,
  }) as unknown as SanteFacts;

let root: Root;
let result: ReturnType<typeof useGoalCap>;
function Probe({ value }: { value: SanteFacts }) {
  result = useGoalCap(value);
  return null;
}
const show = (value = facts()) => act(() => root.render(createElement(Probe, { value })));

beforeEach(() => {
  holder.measures = { data: [{ date: "2026-04-06", weight: 91 }] };
  holder.changes = { data: [], isLoading: false };
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

describe("useGoalCap", () => {
  it("le prévu part de la dépense modélisée : l'observée avalerait l'écart qu'on veut montrer", () => {
    show();
    expect(result.cap!.planned!.changeKg).toBeCloseTo((-700 * 35) / 7700, 5);
    expect(result.cap!.real!.changeKg).toBe(1);
  });

  it("attend tout ce dont le prévu dépend, l'historique des calories compris", () => {
    show();
    expect(result.loading).toBe(false);
    for (const key of Object.keys(LOADED)) {
      show(facts({ loading: { ...LOADED, [key]: true } }));
      expect(result.loading, key).toBe(true);
    }
    holder.changes = { data: undefined, isLoading: true };
    show();
    expect(result.loading).toBe(true);
  });

  it("des pesées illisibles (erreur, ou pause hors connexion) ne sont pas « aucune pesée »", () => {
    holder.measures = { data: undefined };
    show();
    expect(result.failed).toBe(true);
    show(facts({ loading: { ...LOADED, body: true } }));
    expect(result.failed).toBe(false);
    holder.measures = { data: [] };
    show();
    expect(result.failed).toBe(false);
  });

  it("la dernière pesée est la plus récente, telle qu'elle a été notée", () => {
    show();
    expect(result.lastWeighIn).toEqual({ date: "2026-04-06", weightKg: 91 });
  });

  it("sans objectif : pas de cap", () => {
    show(facts({ physicalGoal: null }));
    expect(result.cap).toBeNull();
  });
});
