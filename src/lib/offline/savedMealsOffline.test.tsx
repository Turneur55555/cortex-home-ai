// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Enregistrer, modifier et dupliquer un repas SANS RÉSEAU (demande de Nathan, 29/12/2026), contre les
 * vrais hooks, le vrai store et la vraie file. Avant, ces trois gestes échouaient hors ligne, et les
 * repas déjà enregistrés s'affichaient sans leurs aliments.
 */
type Row = Record<string, unknown> & { id: string };
const USER = "user-repas";
const net = vi.hoisted(() => ({ online: false }));
const server = vi.hoisted(() => ({ rows: new Map<string, Row>(), clock: 0 }));

vi.mock("@/integrations/supabase/client", () => {
  const from = (table: string) => {
    if (table !== "saved_meals") throw new Error(`table inattendue : ${table}`);
    let write: { type: string; payload?: Row } | null = null;
    let id = "";
    const stamp = () => new Date(Date.UTC(2027, 0, 1) + ++server.clock * 1000).toISOString();
    const run = async (one: boolean) => {
      if (!net.online) throw new TypeError("Failed to fetch");
      if (write?.type === "delete") server.rows.delete(id);
      else if (write) {
        const key = write.type === "upsert" ? write.payload!.id : id;
        server.rows.set(key, { ...server.rows.get(key), ...write.payload!, updated_at: stamp() });
        id = key;
      }
      const rows = [...server.rows.values()];
      return one
        ? { data: server.rows.get(id) ?? null, error: null }
        : { data: rows, error: null, count: rows.length };
    };
    const query = {
      select: () => query,
      order: () => query,
      range: () => query,
      eq: (column: string, value: string) => {
        if (column === "id") id = value;
        return query;
      },
      upsert: (payload: Row) => ((write = { type: "upsert", payload }), query),
      update: (payload: Row) => ((write = { type: "update", payload }), query),
      delete: () => ((write = { type: "delete" }), query),
      maybeSingle: () => run(true),
      single: () => run(true),
      then: (ok: (v: unknown) => void, ko: (e: unknown) => void) => run(false).then(ok, ko),
    };
    return query;
  };
  return { supabase: { from } };
});
vi.mock("@/lib/offline/networkStatus", async (original) => ({
  ...(await original<typeof import("@/lib/offline/networkStatus")>()),
  getIsOnline: () => net.online,
}));
vi.mock("@/lib/offline/syncFlush", () => ({ requestSyncFlush: () => undefined }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: USER } }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import {
  useCreateSavedMeal,
  useDuplicateSavedMeal,
  useSavedMeals,
  useUpdateSavedMeal,
} from "@/hooks/use-saved-meals";
import { getOfflineDb, resetOfflineDbForTests } from "./db";
import { processSyncQueue } from "./syncEngine";
import { listAllOperations } from "./syncQueue";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const food = (name: string, grams: number) => ({
  name,
  calories: grams,
  proteins: 1,
  carbs: null,
  fats: null,
  base_calories: 100,
  consumed_quantity: grams,
  consumed_unit: "g",
});

let root: Root;
let client: QueryClient;
let hooks: ReturnType<typeof useProbe>;
function useProbe() {
  return {
    meals: useSavedMeals(),
    create: useCreateSavedMeal(),
    update: useUpdateSavedMeal(),
    duplicate: useDuplicateSavedMeal(),
  };
}
function Probe() {
  hooks = useProbe();
  return null;
}
const shown = () => (hooks.meals.data ?? []).map((m) => [m.name, m.items.map((i) => i.name)]);
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)));
const reread = async () => {
  await act(() => client.invalidateQueries({ queryKey: ["saved_meals"] }));
  await settle();
  await act(() => client.invalidateQueries({ queryKey: ["saved_meals"] }));
  await settle();
};

beforeEach(async () => {
  Object.assign(globalThis, { indexedDB: new IDBFactory(), IDBKeyRange });
  resetOfflineDbForTests();
  server.rows.clear();
  net.online = false;
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { networkMode: "always" } },
  });
  root = createRoot(document.createElement("div"));
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    ),
  );
  await settle();
});
afterEach(() => act(() => root.unmount()));

const save = async (name: string, ...items: ReturnType<typeof food>[]) => {
  await act(() => hooks.create.mutateAsync({ name, meal: "diner", items }));
  await settle();
};

describe("repas enregistrés sans réseau", () => {
  it("un repas composé s'affiche tout de suite avec ses aliments, puis part en une seule fois", async () => {
    await save("Bol", food("Riz", 60), food("Thon", 100));
    expect(shown()).toEqual([["Bol", ["Riz", "Thon"]]]);
    expect(await listAllOperations(USER)).toHaveLength(1);

    net.online = true;
    await processSyncQueue(USER);
    expect(await listAllOperations(USER)).toHaveLength(0);
    expect([...server.rows.values()]).toMatchObject([
      { name: "Bol", meal: "diner", items: [food("Riz", 60), food("Thon", 100)] },
    ]);
    await reread();
    expect(shown()).toEqual([["Bol", ["Riz", "Thon"]]]);
  });

  it("modifier et dupliquer marchent aussi, sur un repas déjà synchronisé", async () => {
    await save("Bol", food("Riz", 60));
    net.online = true;
    await processSyncQueue(USER);
    net.online = false;

    const { id } = hooks.meals.data![0];
    await act(() =>
      hooks.update.mutateAsync({ id, name: "Bol", meal: "dejeuner", items: [food("Riz", 80)] }),
    );
    await act(() => hooks.duplicate.mutateAsync(id));
    await settle();
    expect(
      shown()
        .map(([name]) => name)
        .sort(),
    ).toEqual(["Bol", "Bol (copie)"]);

    net.online = true;
    const { conflicted } = await processSyncQueue(USER);
    expect(conflicted).toBe(0);
    expect([...server.rows.values()].map((r) => [r.name, r.meal, r.items])).toEqual([
      ["Bol", "dejeuner", [food("Riz", 80)]],
      ["Bol (copie)", "dejeuner", [food("Riz", 80)]],
    ]);
  });

  it("en ligne, un repas pas encore parti reste affiché", async () => {
    await save("Bol", food("Riz", 60));
    net.online = true;
    await reread();
    expect(shown()).toEqual([["Bol", ["Riz"]]]);
  });

  it("supprimé sur un autre appareil, il disparaît ici aussi", async () => {
    await save("Bol", food("Riz", 60));
    await save("Soupe", food("Carottes", 200));
    net.online = true;
    await processSyncQueue(USER);
    server.rows.delete([...server.rows.values()].find((r) => r.name === "Bol")!.id);
    await reread();
    expect(shown()).toEqual([["Soupe", ["Carottes"]]]);
  });

  it("une ligne gardée par l'ancienne version, sans aliments ni date, ne casse pas la liste", async () => {
    const db = await getOfflineDb();
    for (const id of ["a", "b"])
      await db.put("entities", {
        key: `saved_meals:${id}`,
        table: "saved_meals",
        localId: id,
        userId: USER,
        data: { id, name: id, meal: null },
        syncStatus: "synced",
        serverUpdatedAt: null,
        localUpdatedAt: "2026-12-01T00:00:00Z",
        deleted: false,
      });
    await reread();
    expect(hooks.meals.isError).toBe(false);
    expect(shown()).toEqual([
      ["a", []],
      ["b", []],
    ]);
  });
});
