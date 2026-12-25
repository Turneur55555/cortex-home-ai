import { beforeEach, describe, expect, it, vi } from "vitest";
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
 * UNE RÉPONSE PÉRIMÉE N'ANNULE JAMAIS UNE ÉCRITURE CONFIRMÉE (INVARIANTS §1.11).
 *
 * Scénario réel : le joueur valide une série ; l'app relit le serveur au même moment ; la file
 * envoie la validation PENDANT que la réponse revient. La réponse montre encore la série « à
 * faire ». Avant ce garde-fou, elle était appliquée : la série se dévalidait à l'écran jusqu'à la
 * lecture suivante (60 s). Le Pilote, qui déroule la séance série par série, y serait revenu.
 */

const USER = "user-1";

interface ServerRow {
  id: string;
  updated_at: string;
  [column: string]: unknown;
}

/** Serveur minimal : une table, des écritures immédiates. */
const server = new Map<string, ServerRow>();
let tick = 0;
const serverNow = () => new Date(Date.UTC(2030, 0, 1) + (tick += 1000)).toISOString();

function table() {
  const single = (row: ServerRow | undefined) => ({
    single: async () =>
      row ? { data: { ...row }, error: null } : { data: null, error: { code: "PGRST116" } },
    maybeSingle: async () => ({ data: row ? { ...row } : null, error: null }),
  });
  return {
    select: () => ({ eq: (_c: string, id: string) => single(server.get(id)) }),
    upsert: (row: ServerRow | ServerRow[]) => {
      if (Array.isArray(row)) {
        for (const one of row) server.set(one.id, { ...one });
        return { select: async () => ({ data: row, error: null }) };
      }
      server.set(row.id, { ...row });
      return { select: () => single(server.get(row.id)) };
    },
    update: (patch: Partial<ServerRow>) => ({
      eq: (_c: string, id: string) => {
        const row = server.get(id);
        if (row) server.set(id, { ...row, ...patch, updated_at: serverNow() } as ServerRow);
        return { select: () => single(server.get(id)) };
      },
    }),
    delete: () => ({
      eq: async (_c: string, id: string) => {
        server.delete(id);
        return { error: null };
      },
    }),
  };
}

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => table() } }));

async function setup() {
  const [{ createOfflineRepository, hydrateEntitiesFromServer }, { processSyncQueue }, marks] =
    await Promise.all([
      import("./repository"),
      import("./syncEngine"),
      import("./confirmedWrites"),
    ]);
  return {
    sets: createOfflineRepository("exercise_sets"),
    hydrate: hydrateEntitiesFromServer,
    flush: () => processSyncQueue(USER),
    ...marks,
  };
}

const NEW_SET = {
  exercise_id: "ex-1",
  set_number: 1,
  reps: 10,
  weight: 80,
  completed: false,
  rest_seconds: null,
  notes: null,
  tempo: null,
};
const everything = { reconcileWithin: () => true };

beforeEach(() => {
  vi.resetModules();
  server.clear();
  Object.assign(globalThis, {
    indexedDB: new IDBFactory(),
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
  });
});

describe("Une réponse serveur partie avant une écriture confirmée", () => {
  it("ne dévalide pas une série validée pendant l'aller-retour", async () => {
    const { sets, hydrate, flush, readMarker } = await setup();
    const set = await sets.create(USER, NEW_SET);
    await flush();

    const marker = readMarker();
    const response = [...server.values()].map((row) => ({ ...row })); // la photo : « à faire »
    await sets.update(set.id, USER, { completed: true });
    await flush();

    await hydrate("exercise_sets", USER, response, { marker, ...everything });
    expect((await sets.get(set.id))?.completed).toBe(true);
  });

  it("ne supprime pas une série créée pendant l'aller-retour", async () => {
    const { sets, hydrate, flush, readMarker } = await setup();
    const marker = readMarker();
    const response: ServerRow[] = []; // la photo : rien encore
    const set = await sets.create(USER, NEW_SET);
    await flush();

    await hydrate("exercise_sets", USER, response, { marker, ...everything });
    expect(await sets.get(set.id)).toBeDefined();
  });

  it("ne fait pas réapparaître une série supprimée pendant l'aller-retour", async () => {
    const { sets, hydrate, flush, readMarker } = await setup();
    const set = await sets.create(USER, NEW_SET);
    await flush();

    const marker = readMarker();
    const response = [...server.values()].map((row) => ({ ...row }));
    await sets.remove(set.id, USER);
    await flush();

    await hydrate("exercise_sets", USER, response, { marker, ...everything });
    expect(await sets.list(USER)).toEqual([]);
  });
});

describe("Une réponse partie APRÈS l'écriture reste appliquée normalement", () => {
  it("prend la valeur du serveur et retire ce qui a été supprimé ailleurs", async () => {
    const { sets, hydrate, flush, readMarker } = await setup();
    const kept = await sets.create(USER, NEW_SET);
    const gone = await sets.create(USER, { ...NEW_SET, set_number: 2 });
    await flush();

    // Depuis un autre appareil : une série modifiée, l'autre supprimée.
    server.set(kept.id, { ...server.get(kept.id)!, reps: 12, updated_at: serverNow() });
    server.delete(gone.id);

    const marker = readMarker();
    const response = [...server.values()].map((row) => ({ ...row }));
    await hydrate("exercise_sets", USER, response, { marker, ...everything });

    expect((await sets.list(USER)).map((s) => [s.id, s.reps])).toEqual([[kept.id, 12]]);
  });
});
