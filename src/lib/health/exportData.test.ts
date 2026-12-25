import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const USER = "u1";
/** Lignes par table ; toute table absente est vide. */
const rowsOf = new Map<string, Array<Record<string, unknown>>>();
let failing: string | null = null;
/** Le plafond silencieux de PostgREST. */
const MAX_ROWS = 1000;

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      let rows = rowsOf.get(table) ?? [];
      const query = {
        select: () => query,
        eq: (column: string, value: string) => {
          rows = rows.filter((row) => row[column] === value);
          return query;
        },
        in: (column: string, values: string[]) => {
          rows = rows.filter((row) => values.includes(String(row[column])));
          return query;
        },
        order: () => query,
        range: async (from: number, to: number) =>
          table === failing
            ? { data: null, error: new Error("refus"), count: null }
            : {
                data: rows.slice(from, Math.min(to + 1, from + MAX_ROWS)),
                error: null,
                count: rows.length,
              },
      };
      return query;
    },
  },
}));

import { EXPORTED_TABLES, fetchAll, NOT_EXPORTED } from "./exportData";

beforeEach(() => {
  rowsOf.clear();
  failing = null;
});

describe("export des données", () => {
  it("au-delà de 1 000 lignes, rien ne manque", async () => {
    rowsOf.set(
      "exercise_sets",
      Array.from({ length: 1976 }, (_, i) => ({ id: `s${i}`, user_id: USER })),
    );
    const data = await fetchAll(USER);
    expect(new Set(data.exercise_sets.map((row) => row.id)).size).toBe(1976);
  });

  it("les aliments des repas enregistrés suivent leur repas, et pas ceux d'un autre", async () => {
    rowsOf.set("saved_meals", [
      { id: "m1", user_id: USER },
      { id: "m2", user_id: "autre" },
    ]);
    rowsOf.set("saved_meal_items", [
      { id: "i1", saved_meal_id: "m1" },
      { id: "i2", saved_meal_id: "m2" },
    ]);
    expect((await fetchAll(USER)).saved_meal_items.map((row) => row.id)).toEqual(["i1"]);
  });

  it("une table illisible fait échouer l'export : jamais un fichier incomplet en silence", async () => {
    failing = "books";
    await expect(fetchAll(USER)).rejects.toThrow("refus");
  });

  it("toute table de la base portant un user_id est exportée, ou écartée exprès", () => {
    const types = readFileSync("src/integrations/supabase/types.ts", "utf8");
    const tables = types.slice(
      types.indexOf("  public: {"),
      types.indexOf("    Views: {", types.indexOf("  public: {")),
    );
    const personal = [...tables.matchAll(/\n {6}(\w+): \{\n {8}Row: \{([\s\S]*?)\n {8}\}/g)]
      .filter(([, , columns]) => /\n\s+user_id:/.test(columns))
      .map(([, name]) => name);
    expect(personal.length).toBeGreaterThan(50);
    expect([...Object.keys(EXPORTED_TABLES), ...NOT_EXPORTED].sort()).toEqual(personal.sort());
  });
});
