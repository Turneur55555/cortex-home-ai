import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { unwrap } from "idb";

/**
 * L'écran affiche d'abord ce que l'appareil connaît (25/12/2026). Avant, Séances et l'Accueil
 * restaient vides le temps d'une vingtaine de requêtes, et indéfiniment si le réseau pendait.
 */

type Row = Record<string, unknown> & { id: string };

const server = new Map<string, Row[]>();
/** Une réponse qui n'arrive jamais : le réseau est « là », mais rien ne revient. */
let hanging = false;
let reads = 0;

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from(table: string) {
      const answer = () => {
        reads += 1;
        if (hanging) return new Promise(() => {});
        const data = server.get(table) ?? [];
        return Promise.resolve({ data: structuredClone(data), error: null, count: data.length });
      };
      const builder = {
        select: () => builder,
        eq: () => builder,
        in: () => builder,
        order: () => builder,
        limit: () => builder,
        range: () => answer(),
        then: (ok: (v: unknown) => void, ko: (e: unknown) => void) => answer().then(ok, ko),
      };
      return builder;
    },
  },
}));

import {
  exerciseSetsRepo,
  readWorkoutHistory,
  refreshWorkoutsFromServer,
  refreshWorkoutsLocalFirst,
  workoutsRepo,
} from "@/hooks/use-fitness";
import { clearAllOfflineDataForTests, getOfflineDb } from "./db";
import { subscribeLocalDataChanges } from "./localDataChanges";
import { createOfflineRepository } from "./repository";
import { workoutsServerRefreshGate } from "./workoutsRefreshWindow";

const USER = "user-instant";
const AT = "2026-12-01T10:00:00.000Z";
const row = (id: string, fields: Record<string, unknown> = {}): Row => ({
  id,
  user_id: USER,
  created_at: AT,
  updated_at: AT,
  ...fields,
});

function seedServer() {
  server.set("workouts", [
    row("w1", { date: "2026-12-01", name: "Dos", status: "completed", discipline: "muscu" }),
  ]);
  server.set("exercises", [
    row("a", { workout_id: "w1", name: "Curl", position: 1 }),
    row("z", { workout_id: "w1", name: "Tirage", position: 0 }),
  ]);
  server.set("exercise_sets", [
    row("s1", { exercise_id: "z", set_number: 2, reps: 8, weight: 60, completed: true }),
    row("s2", { exercise_id: "z", set_number: 1, reps: 10, weight: 55, completed: true }),
  ]);
  server.set("workout_segments", []);
}

const settle = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(async () => {
  await clearAllOfflineDataForTests();
  workoutsServerRefreshGate.reset();
  hanging = false;
  reads = 0;
  seedServer();
});

let unsubscribe: (() => void) | null = null;
afterEach(() => {
  unsubscribe?.();
  unsubscribe = null;
});

describe("affichage immédiat des séances", () => {
  it("un appareil neuf attend le serveur au lieu d'annoncer « aucune séance »", async () => {
    await refreshWorkoutsLocalFirst(USER);
    expect(await workoutsRepo.list(USER)).toHaveLength(1);
  });

  it("avec un historique local, un réseau qui ne répond pas ne retient plus l'écran", async () => {
    await refreshWorkoutsFromServer(USER);
    workoutsServerRefreshGate.reset();
    hanging = true;

    await refreshWorkoutsLocalFirst(USER);

    expect(reads).toBeGreaterThan(4); // la relecture est bien partie, derrière
    expect(await readWorkoutHistory(USER)).toHaveLength(1);
  });

  it("prévient l'écran quand la relecture apporte du neuf, et se tait sinon", async () => {
    await refreshWorkoutsFromServer(USER);
    await settle();
    const changed = vi.fn();
    unsubscribe = subscribeLocalDataChanges(changed);

    workoutsServerRefreshGate.reset();
    await refreshWorkoutsLocalFirst(USER);
    await settle();
    expect(changed).not.toHaveBeenCalled();

    server.get("workouts")!.push(row("w2", { date: "2026-12-02", name: "Pecs" }));
    workoutsServerRefreshGate.reset();
    await refreshWorkoutsLocalFirst(USER);
    await settle();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(await workoutsRepo.list(USER)).toHaveLength(2);
  });

  it("le déroulé suit l'ordre de la séance, pas celui des identifiants", async () => {
    await refreshWorkoutsFromServer(USER);
    const [workout] = await readWorkoutHistory(USER);
    expect(workout.exercises.map((e) => e.name)).toEqual(["Tirage", "Curl"]);
    expect(workout.exercises[0].exercise_sets.map((s) => s.set_number)).toEqual([1, 2]);
  });
});

describe("relecture d'une table", () => {
  const meals = createOfflineRepository("nutrition");
  const read = (rows: Row[]) => () => Promise.resolve({ data: rows, error: null });
  const never = () => new Promise<never>(() => {});

  it("rend la main tout de suite si l'appareil a de quoi montrer", async () => {
    await meals.refresh(USER, read([row("m1", { date: "2026-12-01" })]));
    await meals.refresh(USER, never);
    expect(await meals.list(USER)).toHaveLength(1);
  });

  it("attend quand ce que l'écran montre n'est pas encore sur l'appareil", async () => {
    await meals.refresh(USER, read([row("m1", { date: "2026-12-01" })]));
    await meals.refresh(
      USER,
      read([row("m2", { date: "2026-12-02" })]),
      (meal) => meal.date === "2026-12-02",
    );
    expect(await meals.list(USER)).toHaveLength(2);
  });
});

describe("connexion IndexedDB coupée par iOS", () => {
  it("se rouvre toute seule : la saisie suivante passe", async () => {
    unwrap(await getOfflineDb()).close();

    await exerciseSetsRepo.create(USER, {
      exercise_id: "z",
      set_number: 3,
      reps: 8,
      weight: 60,
      completed: true,
      rest_seconds: null,
    });

    expect(await exerciseSetsRepo.list(USER)).toHaveLength(1);
  });
});
