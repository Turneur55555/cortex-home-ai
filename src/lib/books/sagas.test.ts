import { describe, expect, it } from "vitest";
import { groupBookResults, mergeSteps, stepsOfSaga } from "./bookSearch";
import { describePath, groupSagas, rowOfStep, sagaPath, statusPatch, type Saga } from "./sagas";
import type { Book, SagaStep } from "./types";
import { normalizeBookInput } from "./validation";

const TODAY = "2026-12-29";
const step = (volume: number | null, over: Partial<SagaStep> = {}): SagaStep => ({
  externalId: `s${volume}`,
  title: `Cradle ${volume}`,
  volume,
  author: null,
  released: "2020",
  length: 300,
  isbn: null,
  coverUrl: null,
  ...over,
});
const row = (over: Partial<Book>): Book => ({
  id: "r1",
  user_id: "u",
  kind: "book",
  title: "Cradle, tome 1",
  author: "Will Wight",
  isbn: null,
  status: "read",
  rating: null,
  started_on: null,
  finished_on: null,
  genre: null,
  pages: null,
  review: null,
  cover_url: null,
  cover_path: null,
  external_id: null,
  series: "Cradle",
  volume: 1,
  saga_ref: null,
  description: null,
  published_year: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  ...over,
});
const sagaOf = (...rows: Book[]): Saga => groupSagas(rows).sagas[0];
const states = (saga: Saga, online: SagaStep[]) =>
  sagaPath(saga, online, TODAY).map(({ number, state }) => `${number} ${state}`);

describe("grouper", () => {
  it("la dernière touchée d'abord ; un livre et un film du même nom restent deux sagas", () => {
    const { sagas, alone } = groupSagas([
      row({ id: "a", series: "Dune" }),
      row({ id: "b", series: "dune", volume: 2 }),
      row({ id: "c", series: "Dune", kind: "movie", updated_at: "2026-05-01T00:00:00Z" }),
      row({ id: "d", series: null }),
    ]);
    expect(sagas.map(({ key, rows }) => [key, rows.length])).toEqual([
      ["movie-dune", 1],
      ["book-dune", 2],
    ]);
    expect(alone.map(({ id }) => id)).toEqual(["d"]);
  });
});

describe("le chemin", () => {
  it("fait, la suite, ce qui attend, et ce qui n'est pas sorti", () => {
    const online = [step(1), step(2), step(3), step(4, { released: "2028" })];
    expect(states(sagaOf(row({})), online)).toEqual(["1 done", "2 next", "3 later", "4 upcoming"]);
  });

  it("une étape en cours est la seule à mener la suite", () => {
    const saga = sagaOf(row({}), row({ id: "r3", volume: 3, status: "reading" }));
    expect(states(saga, [step(1), step(2), step(3)])).toEqual(["1 done", "2 later", "3 current"]);
  });

  it("hors connexion, les tomes sautés tiennent leur place", () => {
    expect(states(sagaOf(row({ volume: 3 })), [])).toEqual(["1 next", "2 later", "3 done"]);
  });

  it("une étape ne répète pas le nom de sa saga", () => {
    const names = (kind: Book["kind"], series: string, titles: string[]) =>
      sagaPath(
        sagaOf(row({ kind, series, title: titles[0] })),
        titles.map((title, i) => step(i + 1, { title })),
        TODAY,
      ).map(({ name }) => name);
    expect(
      names("book", "Primal Hunter", ["Primal Hunter - Tome 1", "Primal hunter. Tome 2"]),
    ).toEqual(["Tome 1", "Tome 2"]);
    expect(names("book", "One Piece", ["ONE PIECE 1", "ONE PIECE 2 海賊団"])).toEqual([
      "Tome 1",
      "Tome 2",
    ]);
    expect(names("show", "Severance", ["Severance, saison 1"])).toEqual(["Saison 1"]);
    expect(
      names("movie", "Le Seigneur des anneaux", ["Le Seigneur des anneaux : Les Deux Tours"]),
    ).toEqual(["Les Deux Tours"]);
    expect(names("movie", "Iron Man", ["Iron Man", "Iron Man 2"])).toEqual([
      "Iron Man",
      "Iron Man 2",
    ]);
  });
});

describe("la phrase", () => {
  const say = (saga: Saga, online: SagaStep[]) =>
    describePath(saga.kind, sagaPath(saga, online, TODAY)).replace(/\s/g, " ");
  it("compte ce qui est fait et ce qui attend, jamais un total incomplet", () => {
    expect(say(sagaOf(row({})), [step(1), step(2), step(3)])).toBe(
      "1 tome lu, 2 t'attendent : 600 pages.",
    );
    expect(say(sagaOf(row({})), [step(1), step(2, { length: null }), step(3)])).toBe(
      "1 tome lu, 2 t'attendent.",
    );
  });
  it("à jour : elle dit quand vient la suite", () => {
    const show = sagaOf(row({ kind: "show", series: "Severance", title: "Saison 1" }));
    expect(say(show, [step(1), step(2, { released: "9999" })])).toBe(
      "1 saison vue. La suite est annoncée.",
    );
    expect(say(show, [step(1), step(2, { released: "2027-02-01" })])).toBe(
      "1 saison vue. La suite est prévue en 2027.",
    );
  });
});

describe("écrire", () => {
  it("une étape de la source devient une ligne complète", () => {
    const [first] = sagaPath(sagaOf(row({ volume: 2 })), [step(1, { isbn: "978" })], TODAY);
    const saga = { kind: "book" as const, title: "Cradle", ref: "inv:1", author: "Will Wight" };
    expect(normalizeBookInput(rowOfStep(saga, first, "to_read"))).toMatchObject({
      kind: "book",
      title: "Cradle 1",
      author: "Will Wight",
      series: "Cradle",
      volume: 1,
      saga_ref: "inv:1",
      external_id: "s1",
      published_year: 2020,
      pages: 300,
    });
  });
  it("revenir en arrière efface la note et les dates ; finir garde celles qu'on a", () => {
    const done = { rating: 4, started_on: "2026-12-01", finished_on: "2026-12-10" };
    expect(statusPatch(done, "to_read", TODAY)).toEqual({
      status: "to_read",
      rating: null,
      started_on: null,
      finished_on: null,
    });
    expect(statusPatch(done, "read", TODAY)).toEqual({ status: "read", ...done });
    expect(statusPatch(null, "reading", TODAY).started_on).toBe(TODAY);
    expect(statusPatch(null, "read").finished_on).toBeNull();
  });
});

describe("la recherche de livres", () => {
  const found = (title: string, over: Partial<SagaStep> = {}) =>
    step(null, { externalId: title, title, ...over });

  it("réunit les tomes de plusieurs sources en une saga, la plus proche d'abord", () => {
    const hits = groupBookResults(
      "primal hunter",
      [
        { ref: "wd:1", title: "Hunter × Hunter", coverUrl: null },
        { ref: "inv:1", title: "Primal Hunter", coverUrl: null },
      ],
      [
        [found("Primal hunter Tome 2", { coverUrl: "c2", released: null, length: null })],
        [
          found("Primal hunter"),
          found("Primal hunter. Tome 1", { author: "Zogarth", length: 730 }),
          found("Primal hunter. Tome 2", { released: "2025", length: 726 }),
        ],
      ],
    );
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ ref: "inv:1", title: "Primal Hunter", author: "Zogarth" });
    expect(hits[0].steps).toMatchObject([
      { volume: 1, length: 730 },
      { volume: 2, length: 726, released: "2025", coverUrl: "c2" },
    ]);
  });

  it("les tomes anglais bien plus loin ne prolongent pas l'édition française", () => {
    const steps = stepsOfSaga("Primal Hunter", [
      [1, 2, 3].map((n) => found(`Primal hunter. Tome ${n}`)),
      [found("The Primal Hunter 11"), found("The Primal Hunter 12")],
    ]);
    expect(steps.map(({ volume }) => volume)).toEqual([1, 2, 3]);
  });

  it("deux fiches du même tome se complètent", () => {
    const [merged] = mergeSteps([step(1, { length: null })], [step(1, { length: 412 })]);
    expect(merged.length).toBe(412);
  });
});
