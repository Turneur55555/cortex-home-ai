import { describe, expect, it } from "vitest";
import { buildTasteProfile, filterNewSuggestions, parseSuggestions } from "./recommendations";
import { bookKey, normalizeBookInput, validateBookInput } from "./validation";
import type { Book } from "./types";

const mk = (o: Partial<Book>): Book => ({
  id: o.id ?? "1",
  user_id: "u",
  kind: "book",
  title: "T",
  author: null,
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
  series: null,
  volume: null,
  saga_ref: null,
  description: null,
  published_year: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  ...o,
});

describe("validation", () => {
  it("exige un titre", () => {
    expect(validateBookInput({ kind: "book", title: "  ", status: "read" })).toMatch(/titre/i);
  });
  it("refuse une fin avant le début", () => {
    expect(
      validateBookInput({
        kind: "book",
        title: "x",
        status: "read",
        started_on: "2026-05-02",
        finished_on: "2026-05-01",
      }),
    ).toMatch(/date/i);
  });
  it("ne garde la note et la date de fin que pour un livre lu", () => {
    const n = normalizeBookInput({
      kind: "book",
      title: " x ",
      status: "to_read",
      rating: 5,
      finished_on: "2026-01-01",
    });
    expect(n.title).toBe("x");
    expect(n.rating).toBeNull();
    expect(n.finished_on).toBeNull();
  });
  it("borne la note entre 1 et 5", () => {
    expect(normalizeBookInput({ kind: "book", title: "x", status: "read", rating: 9 }).rating).toBe(
      5,
    );
  });
  it("bookKey ignore casse et accents", () => {
    expect(bookKey("L'Étranger", "Albert Camus")).toBe(bookKey("l etranger", "albert  camus"));
  });
});

describe("recommandations", () => {
  it("le profil sépare aimés / pas aimés et liste les livres possédés", () => {
    const p = buildTasteProfile([
      mk({ id: "1", title: "A", rating: 5, genre: "SF" }),
      mk({ id: "2", title: "B", rating: 1 }),
      mk({ id: "3", title: "C", status: "to_read" }),
    ]);
    expect(p.liked.map((l) => l.title)).toEqual(["A"]);
    expect(p.disliked.map((l) => l.title)).toEqual(["B"]);
    expect(p.owned).toEqual(["A", "B", "C"]);
    expect(p.favoriteGenres).toEqual(["SF"]);
  });
  it("parseSuggestions ignore les éléments mal formés", () => {
    const r = parseSuggestions({
      suggestions: [{ title: "Dune", author: "Herbert", why: "SF" }, { title: "" }, 3, null],
    });
    expect(r).toEqual([{ title: "Dune", author: "Herbert", why: "SF" }]);
    expect(parseSuggestions("nope")).toEqual([]);
  });
  it("filterNewSuggestions retire les livres déjà présents et les doublons", () => {
    const r = filterNewSuggestions(
      [
        { title: "dune", author: "frank herbert", why: "" },
        { title: "Neuromancien", author: "Gibson", why: "" },
        { title: "Neuromancien", author: "Gibson", why: "" },
      ],
      [mk({ title: "Dune", author: "Frank Herbert" })],
    );
    expect(r.map((s) => s.title)).toEqual(["Neuromancien"]);
  });
});
