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
 * LES CHARGES DE DÉPART, DE BOUT EN BOUT ET HORS CONNEXION (INVARIANTS §2.5).
 *
 * La règle est testée à part (`lib/fitness/startingSets.test.ts`). Ici, le branchement réel, contre
 * les VRAIS repositories : le modèle est enregistré à 75 kg, la séance est faite à 80, et la
 * séance suivante démarre à 80 — en salle, sans réseau.
 */

const USER = "user-start";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from() {
      throw new Error("Démarrer une séance hors ligne ne doit JAMAIS appeler le serveur.");
    },
    functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
    auth: { getUser: async () => ({ data: { user: { id: USER } }, error: null }) },
  },
}));
vi.mock("@/lib/offline/networkStatus", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/offline/networkStatus")>();
  return { ...actual, getIsOnline: () => false };
});
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: { id: USER }, session: null, loading: false }),
}));
vi.mock("@/lib/activity", () => ({ logActivity: () => undefined }));
vi.mock("@/lib/offline/syncFlush", () => ({ requestSyncFlush: () => undefined }));
vi.mock("@/hooks/useVerifyExerciseRanksForSession", () => ({
  verifyExerciseRanksForSession: () => undefined,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/exerciseResolution", () => ({
  resolveExerciseIds: async (labels: unknown[]) => labels.map(() => null),
  tryResolveExerciseId: async () => null,
}));

// Imports après les mocks (vi.mock est hissé).
import {
  useActiveWorkout,
  useAddExerciseToActiveWorkout,
  useLogDoneWorkout,
} from "@/hooks/use-fitness";
import {
  useCreateWorkoutTemplate,
  useStartWorkoutFromSavedTemplate,
  useUpdateWorkoutTemplate,
  useWorkoutTemplates,
} from "@/hooks/useWorkoutTemplates";
import { addDaysYMD, localDateYMD } from "@/lib/dates";
import { resetOfflineDbForTests } from "./db";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function useApp() {
  return {
    templates: useWorkoutTemplates(),
    active: useActiveWorkout(),
    create: useCreateWorkoutTemplate(),
    update: useUpdateWorkoutTemplate(),
    logDone: useLogDoneWorkout(),
    start: useStartWorkoutFromSavedTemplate(),
    addExercise: useAddExerciseToActiveWorkout(),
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

const exercise = (name: string, sets: number, reps: number, weight: number) => ({
  kind: "exercise" as const,
  name,
  default_sets: sets,
  default_reps: reps,
  default_weight: weight,
});
const done = (name: string, sets: number, reps: number, weight: number) => ({
  name,
  imagePath: null,
  exerciseReferenceId: null,
  sets: Array.from({ length: sets }, () => ({ reps, weight })),
});
const activeSets = () =>
  (app.active.data?.exercises ?? []).map((e) => [
    e.name,
    e.exercise_sets.map((s) => `${s.weight}x${s.reps}${s.completed ? " ✓" : ""}`),
  ]);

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
    app.create.mutateAsync({
      name: "Dos",
      icon: "Dumbbell",
      color: "primary",
      items: [exercise("Tirage horizontal", 3, 10, 75), exercise("Face pull", 2, 10, 27.5)],
    }),
  );
  await run(() =>
    app.logDone.mutateAsync({
      name: "Dos",
      date: addDaysYMD(localDateYMD(), -1),
      durationMinutes: 45,
      exercises: [done("Tirage horizontal", 3, 10, 80)],
    }),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Démarrer un modèle, hors connexion", () => {
  it("prépare les charges faites hier, et le modèle pour ce qui n'a pas été fait", async () => {
    await run(() => app.start.mutateAsync(app.templates.data![0]));
    expect(activeSets()).toEqual([
      ["Tirage horizontal", ["80x10", "80x10", "80x10"]],
      ["Face pull", ["27.5x10", "27.5x10"]],
    ]);
  });

  it("la liste des modèles annonce exactement ce qui démarrera", () => {
    const [tirage, facePull] = app.templates.data![0].exercises;
    expect(tirage).toMatchObject({ default_sets: 3, default_reps: 10, default_weight: 80 });
    expect(facePull).toMatchObject({ default_sets: 2, default_reps: 10, default_weight: 27.5 });
  });

  it("un réglage fait ensuite dans l'éditeur est respecté", async () => {
    await run(() =>
      app.update.mutateAsync({
        id: app.templates.data![0].id,
        name: "Dos",
        icon: "Dumbbell",
        color: "primary",
        items: [exercise("Tirage horizontal", 4, 8, 85)],
      }),
    );
    await run(() => app.start.mutateAsync(app.templates.data![0]));
    expect(activeSets()).toEqual([["Tirage horizontal", ["85x8", "85x8", "85x8", "85x8"]]]);
  });

  it("un exercice ajouté pendant la séance arrive avec ses séries, un inconnu avec une série vide", async () => {
    await run(() => app.start.mutateAsync({ ...app.templates.data![0], exercises: [] }));
    const workoutId = app.active.data!.id;
    await run(() => app.addExercise.mutateAsync({ workoutId, name: "Tirage horizontal" }));
    await run(() => app.addExercise.mutateAsync({ workoutId, name: "Hack squat" }));
    expect(activeSets()).toEqual([
      ["Tirage horizontal", ["80x10", "80x10", "80x10"]],
      ["Hack squat", ["nullxnull"]],
    ]);
  });
});
