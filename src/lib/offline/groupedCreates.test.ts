import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Les séries d'une séance partent ensemble (25/12/2026) : une par une, la clôture, donc l'XP,
 * attendait 22 allers-retours. L'ordre de la file ne change pas, et un refus ne perd rien.
 */

type Row = Record<string, unknown> & { id: string };
const requests: Array<{ table: string; ids: string[] }> = [];
const stored = new Map<string, Row>();
let refuseGroups = false;

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      upsert(payload: Row | Row[]) {
        const rows = Array.isArray(payload) ? payload : [payload];
        requests.push({ table, ids: rows.map((row) => row.id) });
        const refused = refuseGroups && Array.isArray(payload);
        if (!refused) for (const row of rows) stored.set(row.id, row);
        const answer = { data: refused ? null : payload, error: refused ? new Error("non") : null };
        const selection = Object.assign(Promise.resolve(answer), {
          single: () => Promise.resolve(answer),
        });
        return { select: () => selection };
      },
    }),
  },
}));

import { clearAllOfflineDataForTests } from "./db";
import { createOfflineRepository } from "./repository";
import { processSyncQueue } from "./syncEngine";
import { listAllOperations } from "./syncQueue";

const USER = "user-group";
const exercises = createOfflineRepository("exercises");
const sets = createOfflineRepository("exercise_sets");
const meals = createOfflineRepository("nutrition");

async function queueExercise(name: string, setCount: number) {
  const exercise = await exercises.create(USER, { workout_id: "w", name, position: 0 });
  for (let set_number = 1; set_number <= setCount; set_number += 1) {
    await sets.create(USER, { exercise_id: exercise.id, set_number, reps: 10, weight: 50 });
  }
}

beforeEach(async () => {
  await clearAllOfflineDataForTests();
  requests.length = 0;
  stored.clear();
  refuseGroups = false;
});

describe("créations groupées", () => {
  it("les séries d'un exercice partent en une requête, toujours après leur exercice", async () => {
    await queueExercise("Tirage", 4);
    await queueExercise("Curl", 3);
    const result = await processSyncQueue(USER);

    expect(requests.map((r) => [r.table, r.ids.length])).toEqual([
      ["exercises", 1],
      ["exercise_sets", 4],
      ["exercises", 1],
      ["exercise_sets", 3],
    ]);
    expect(result.succeeded).toBe(9);
    expect(await listAllOperations(USER)).toHaveLength(0);
  });

  it("groupe refusé : chaque série repart seule, aucune n'est perdue", async () => {
    refuseGroups = true;
    await queueExercise("Tirage", 3);
    const result = await processSyncQueue(USER);
    expect(result).toMatchObject({ succeeded: 4, retried: 0, blocked: 0 });
    expect(stored.size).toBe(4);
  });

  it("les autres tables partent une par une, comme avant", async () => {
    const meal = { date: "2026-12-25", meal: "diner", name: "Riz" };
    await meals.create(USER, meal);
    await meals.create(USER, meal);
    await processSyncQueue(USER);
    expect(requests.map((r) => r.ids.length)).toEqual([1, 1]);
  });
});
