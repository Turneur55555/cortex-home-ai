// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  IDBCursor,
  IDBCursorWithValue,
  IDBDatabase,
  IDBFactory,
  IDBIndex,
  IDBKeyRange,
  IDBObjectStore,
  IDBOpenDBRequest,
  IDBRequest,
  IDBTransaction,
  IDBVersionChangeEvent,
} from "fake-indexeddb";

/**
 * REVENIR SUR UNE SÉANCE FINIE, DE BOUT EN BOUT ET HORS CONNEXION (INVARIANTS §2.8).
 *
 * Les VRAIS hooks, les VRAIS repositories, la VRAIE file : reprendre une séance terminée trop tôt, corriger ses
 * séries, lui ajouter un exercice oublié. Le faux serveur ne sert qu'à voir dans quel ordre la file part.
 */

const USER = "user-past";
type Row = Record<string, unknown> & { id: string };
const server = new Map<string, Map<string, Row>>();
/** Les états d'une séance, dans l'ordre où le serveur les a reçus. */
let sentStatuses: unknown[] = [];
let failingTable: string | null = null;

vi.mock("@/integrations/supabase/client", () => {
  const table = (name: string) => {
    if (!server.has(name)) server.set(name, new Map());
    const rows = server.get(name)!;
    let write: { rows?: Row[]; patch?: Record<string, unknown> } | null = null;
    let id: string | null = null;
    const run = async () => {
      if (!write) return { data: id ? (rows.get(id) ?? null) : [...rows.values()], error: null };
      if (name === failingTable) return { data: null, error: { message: "réseau" } };
      const saved = (write.rows ?? [{ ...rows.get(id!)!, ...write.patch }]).map((row) => ({
        ...row,
        updated_at: new Date().toISOString(),
      }));
      for (const row of saved) {
        rows.set(row.id, row);
        const { status } = row as { status?: unknown };
        if (name === "workouts" && status !== sentStatuses.at(-1)) sentStatuses.push(status);
      }
      return { data: write.rows && write.rows.length > 1 ? saved : saved[0], error: null };
    };
    const builder: Record<string, unknown> = {
      upsert(payload: Row | Row[]) {
        write = { rows: [payload].flat() };
        return builder;
      },
      update(patch: Record<string, unknown>) {
        write = { patch };
        return builder;
      },
      eq(column: string, value: string) {
        if (column === "id") id = value;
        return builder;
      },
      single: run,
      maybeSingle: run,
      then: (resolve: (value: unknown) => void, reject: (error: unknown) => void) =>
        run().then(resolve, reject),
    };
    for (const chained of ["select", "order", "limit", "in", "range"])
      builder[chained] = () => builder;
    return builder;
  };
  return {
    supabase: {
      from: table,
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
      auth: { getUser: async () => ({ data: { user: { id: USER } }, error: null }) },
    },
  };
});
vi.mock("@/lib/offline/networkStatus", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/offline/networkStatus")>();
  return { ...actual, getIsOnline: () => false };
});
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: { id: USER }, session: null, loading: false }),
}));
vi.mock("@/lib/activity", () => ({ logActivity: () => undefined }));
vi.mock("@/lib/offline/syncFlush", () => ({ requestSyncFlush: () => undefined }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/exerciseResolution", () => ({
  resolveExerciseIds: async (labels: unknown[]) => labels.map(() => null),
  tryResolveExerciseId: async () => null,
}));

// Imports après les mocks (vi.mock est hissé).
import {
  exercisesRepo,
  useActiveWorkout,
  useFinishWorkout,
  useLogDoneWorkout,
  useStartWorkout,
  useTrainingHistory,
} from "@/hooks/use-fitness";
import { useAddPastExercise, useChangePastSet, useReopenWorkout } from "@/hooks/usePastSession";
import { addDaysYMD, localDateYMD } from "@/lib/dates";
import { buildGroups } from "@/lib/fitness/workoutGrouping";
import { resetOfflineDbForTests } from "./db";
import { processSyncQueue } from "./syncEngine";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function useApp() {
  return {
    history: useTrainingHistory(),
    active: useActiveWorkout(),
    start: useStartWorkout(),
    logDone: useLogDoneWorkout(),
    finish: useFinishWorkout(),
    reopen: useReopenWorkout(),
    changeSet: useChangePastSet(),
    addExercise: useAddPastExercise(),
  };
}

let app: ReturnType<typeof useApp>;
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

function Probe() {
  app = useApp();
  return null;
}

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)));
const run = async (action: () => Promise<unknown>) => {
  await act(async () => {
    await action();
  });
  await act(async () => client.invalidateQueries());
  await settle();
};

const done = (name: string, sets: number, reps: number, weight: number) => ({
  name,
  imagePath: null,
  exerciseReferenceId: null,
  sets: Array.from({ length: sets }, () => ({ reps, weight })),
});
const session = () => app.history.data!.find(({ name }) => name === "Dos")!;
const pastSets = () =>
  buildGroups(session().exercises).map((group) => [
    group.name,
    group.series.map(({ weight, reps }) => `${weight}x${reps}`),
  ]);
const activeSets = () =>
  app.active.data!.exercises.map((e) => [
    e.name,
    e.exercise_sets.map((s) => `${s.weight}x${s.reps}${s.completed ? " ✓" : ""}`),
  ]);
const row = (name: string) => session().exercises.find((exercise) => exercise.name === name)!;
/** Un exercice noté sans aucune série, comme l'ancien formulaire le faisait. */
const addRow = (
  position: number,
  name: string,
  summary: { sets: number | null; reps: number | null; weight: number | null },
) =>
  exercisesRepo.create(USER, {
    workout_id: session().id,
    name,
    position,
    image_path: null,
    exercise_reference_id: null,
    notes: null,
    superset_group: null,
    muscle_groups: null,
    ...summary,
  });
const nothing = { sets: null, reps: null, weight: null };

beforeEach(async () => {
  Object.assign(globalThis, {
    indexedDB: new IDBFactory(),
    IDBCursor,
    IDBCursorWithValue,
    IDBDatabase,
    IDBIndex,
    IDBKeyRange,
    IDBObjectStore,
    IDBOpenDBRequest,
    IDBRequest,
    IDBTransaction,
    IDBVersionChangeEvent,
  });
  resetOfflineDbForTests();
  server.clear();
  sentStatuses = [];
  failingTable = null;
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    ),
  );
  await run(() =>
    app.logDone.mutateAsync({
      name: "Dos",
      date: localDateYMD(),
      durationMinutes: 45,
      exercises: [done("Tirage horizontal", 3, 10, 80), done("Face pull", 2, 12, 27.5)],
    }),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Reprendre une séance terminée trop tôt", () => {
  it("elle repart là où elle en était, et son chrono de ce qu'elle avait duré", async () => {
    await run(() => app.reopen.mutateAsync(session().id));
    expect(activeSets()).toEqual([
      ["Tirage horizontal", ["80x10 ✓", "80x10 ✓", "80x10 ✓"]],
      ["Face pull", ["27.5x12 ✓", "27.5x12 ✓"]],
    ]);
    const minutes = (Date.now() - Date.parse(app.active.data!.created_at)) / 60_000;
    expect(minutes).toBeCloseTo(45, 0);
  });

  it("se termine à nouveau, autant de fois qu'il faut, sans perdre une série", async () => {
    const before = pastSets();
    for (const _time of [1, 2]) {
      await run(() => app.reopen.mutateAsync(session().id));
      await run(() => app.finish.mutateAsync(app.active.data!));
      expect(app.active.data).toBeNull();
      expect(session()).toMatchObject({ status: "completed", duration_minutes: 45 });
      expect(pastSets()).toEqual(before);
    }
  });

  it("un exercice laissé de côté retrouve ses séries, à faire ; noté en résumé, il est fait", async () => {
    await run(() =>
      app.logDone.mutateAsync({
        name: "Avant",
        date: addDaysYMD(localDateYMD(), -3),
        durationMinutes: 20,
        exercises: [done("Rack pull", 2, 5, 100)],
      }),
    );
    await addRow(2, "Rack pull", nothing);
    await addRow(3, "Shrugs", { sets: 2, reps: 15, weight: 30 });
    await addRow(4, "Hack squat", nothing);
    await run(() => app.reopen.mutateAsync(session().id));
    expect(activeSets().slice(2)).toEqual([
      ["Rack pull", ["100x5", "100x5"]],
      ["Shrugs", ["30x15 ✓", "30x15 ✓"]],
      ["Hack squat", ["nullxnull"]],
    ]);
    // Pendant la séance, seules ses séries parlent : plus rien dans les colonnes résumé.
    for (const exercise of app.active.data!.exercises) expect(exercise).toMatchObject(nothing);
  });

  it("jamais deux séances en cours", async () => {
    const { id } = session();
    await run(() => app.start.mutateAsync({ name: "Jambes", gym_location: "On Air" }));
    await expect(act(async () => app.reopen.mutateAsync(id))).rejects.toThrow(
      "Une séance est déjà en cours.",
    );
    expect(session().status).toBe("completed");
  });

  it("dans la file, la reprise ne double jamais la clôture qui attend encore ses séries", async () => {
    await run(() => app.reopen.mutateAsync(session().id));
    await run(() => app.finish.mutateAsync(app.active.data!));
    // Les séries ne passent pas : ni la clôture, ni la reprise, ni la seconde clôture ne partent.
    failingTable = "exercise_sets";
    await processSyncQueue(USER);
    expect(sentStatuses).toEqual(["active"]);
    failingTable = null;
    await processSyncQueue(USER);
    expect(sentStatuses).toEqual(["active", "completed", "active", "completed"]);
    expect(server.get("workouts")!.get(session().id)).toMatchObject({ status: "completed" });
  });
});

describe("Corriger une séance finie", () => {
  const change = (name: string, rank: number, values: { reps: number; weight: number } | null) =>
    run(() =>
      app.changeSet.mutateAsync({
        exerciseId: row(name).id,
        setId: row(name).exercise_sets[rank]?.id ?? null,
        rank,
        values,
      }),
    );

  it("une série change, une autre s'ajoute, une autre s'en va : le résumé suit", async () => {
    await change("Tirage horizontal", 1, { reps: 8, weight: 85 });
    await change("Tirage horizontal", 3, { reps: 6, weight: 90 });
    await change("Face pull", 0, null);
    expect(pastSets()).toEqual([
      ["Tirage horizontal", ["80x10", "85x8", "80x10", "90x6"]],
      ["Face pull", ["27.5x12"]],
    ]);
    expect(row("Tirage horizontal")).toMatchObject({ sets: 4, reps: 6, weight: 90 });
    expect(row("Face pull")).toMatchObject({ sets: 1, reps: 12, weight: 27.5 });
    expect(session()).toMatchObject({ status: "completed", duration_minutes: 45 });
  });

  it("noté en résumé, un exercice devient de vraies séries dès la première correction", async () => {
    await run(() => addRow(2, "Shrugs", { sets: 3, reps: 15, weight: 30 }));
    await change("Shrugs", 2, { reps: 12, weight: 32.5 });
    expect(row("Shrugs").exercise_sets).toHaveLength(3);
    expect(pastSets().at(-1)).toEqual(["Shrugs", ["30x15", "30x15", "32.5x12"]]);
  });

  it("sans plus aucune série, l'exercice quitte la séance", async () => {
    await change("Face pull", 1, null);
    await change("Face pull", 0, null);
    expect(session().exercises.map(({ name }) => name)).toEqual(["Tirage horizontal"]);
  });

  it("un exercice oublié s'ajoute avec ses séries, faites", async () => {
    const sets = [
      { reps: 1, duration_seconds: 60, weight: 24 },
      { reps: 1, duration_seconds: 45, weight: 24 },
    ];
    await run(() =>
      app.addExercise.mutateAsync({ workoutId: session().id, name: "Farmer’s Carry", sets }),
    );
    expect(row("Farmer’s Carry")).toMatchObject({ position: 2, sets: 2, reps: 1, weight: 24 });
    expect(row("Farmer’s Carry").exercise_sets).toMatchObject(
      sets.map((set) => ({ ...set, completed: true })),
    );
  });
});
