// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const server = vi.hoisted(() => ({ calls: [] as unknown[], history: [] as unknown[] }));
vi.mock("@/integrations/supabase/client", () => {
  const reading = {
    eq: () => reading,
    order: () => reading,
    limit: async () => ({ data: [...server.history], error: null }),
  };
  return {
    supabase: {
      rpc: async (name: string, args: object) => {
        server.calls.push([name, args]);
        return { error: null };
      },
      from: (table: string) => ({
        select: () => reading,
        upsert: async (row: object) => {
          server.calls.push([table, row]);
          return { error: null };
        },
      }),
    },
  };
});
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { useCalorieChanges, useUpsertNutritionGoals } from "./useNutritionGoals";

let root: Root;
let client: QueryClient;
let save: ReturnType<typeof useUpsertNutritionGoals>;
let changes: ReturnType<typeof useCalorieChanges>;
function Probe() {
  save = useUpsertNutritionGoals();
  changes = useCalorieChanges();
  return null;
}
const mount = () =>
  act(async () =>
    root.render(createElement(QueryClientProvider, { client }, createElement(Probe))),
  );

beforeEach(() => {
  localStorage.clear();
  server.calls = [];
  server.history = [];
  client = new QueryClient();
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

const GOALS = { calories: 2000, proteins: 150, carbs: 180, fats: 60 };

describe("objectifs saisis à la main", () => {
  it("un changement de calories est daté par la base, puis le reste s'enregistre", async () => {
    client.setQueryData(["nutrition_goals"], GOALS);
    await mount();
    await act(async () => save.mutateAsync({ ...GOALS, calories: 2200 }));
    expect(server.calls).toEqual([
      [
        "apply_calorie_goal_adjustment",
        { _mode: "manual_apply", _applied_calories: 2200, _reason: "Saisi à la main." },
      ],
      ["nutrition_goals", { user_id: "u1", ...GOALS, calories: 2200 }],
    ]);
  });

  it("changer une macro, ou effacer les calories, ne date aucun changement", async () => {
    client.setQueryData(["nutrition_goals"], GOALS);
    await mount();
    await act(async () => save.mutateAsync({ ...GOALS, proteins: 160 }));
    await act(async () => save.mutateAsync({ ...GOALS, calories: null }));
    expect(server.calls.map((call) => (call as [string])[0])).toEqual([
      "nutrition_goals",
      "nutrition_goals",
    ]);
  });
});

describe("useCalorieChanges", () => {
  it("du plus ancien au plus récent, au jour local", async () => {
    const at = (day: number) => new Date(2026, 2, day, 0, 30).toISOString();
    server.history = [
      { created_at: at(20), previous_calories: 2200, applied_calories: 2000 },
      { created_at: at(9), previous_calories: null, applied_calories: 2200 },
    ];
    await mount();
    await act(async () => vi.waitFor(() => expect(changes.data).toHaveLength(2)));
    expect(changes.data).toEqual([
      { date: "2026-03-09", fromKcal: null, toKcal: 2200 },
      { date: "2026-03-20", fromKcal: 2200, toKcal: 2000 },
    ]);
  });
});
