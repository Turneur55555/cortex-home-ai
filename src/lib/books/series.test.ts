import { describe, expect, it } from "vitest";
import { annotateSeries, parseExplicitVolume, parseTrailingNumber, sagaKey } from "./series";

describe("parseExplicitVolume", () => {
  it.each([
    ["Harry Potter, Tome 1 : Harry Potter à l'école des sorciers", "Harry Potter", 1],
    ["One Piece T03", "One Piece", 3],
    ["La Horde du Contrevent - Vol. 2", "La Horde du Contrevent", 2],
    ["Dune (Dune Chronicles, #1)", "Dune Chronicles", 1],
    ["The Primal Hunter (The Primal Hunter #4)", "The Primal Hunter", 4],
    ["Mistborn Book 2", "Mistborn", 2],
    ["Cradle #3", "Cradle", 3],
    ["Les Rois maudits, tome 2,5", "Les Rois maudits", 2.5],
  ])("%s", (title, series, volume) => {
    expect(parseExplicitVolume(title)).toEqual({ series, volume });
  });

  it("ne voit pas de tome dans un titre ordinaire", () => {
    expect(parseExplicitVolume("L'Étranger")).toBeNull();
    expect(parseExplicitVolume("1984")).toBeNull();
    expect(parseExplicitVolume("Le Petit Prince")).toBeNull();
  });
});

describe("parseTrailingNumber", () => {
  it("repère un numéro final", () => {
    expect(parseTrailingNumber("The Primal Hunter 2")).toEqual({
      base: "The Primal Hunter",
      volume: 2,
    });
  });
  it("ignore les années et les titres numériques", () => {
    expect(parseTrailingNumber("1984")).toBeNull();
    expect(parseTrailingNumber("Paris 1900")).toBeNull();
  });
});

describe("annotateSeries", () => {
  const r = (
    title: string,
    extra: Partial<{ sourceSaysSeries: boolean; subtitle: string }> = {},
  ) => ({
    title,
    series: null as string | null,
    volume: null as number | null,
    ...extra,
  });

  it("corrobore les numéros de fin de titre entre résultats", () => {
    const out = annotateSeries([
      r("The Primal Hunter"),
      r("The Primal Hunter 2"),
      r("The Primal Hunter 3"),
    ]);
    expect(out.map((o) => [o.series, o.volume])).toEqual([
      ["The Primal Hunter", null],
      ["The Primal Hunter", 2],
      ["The Primal Hunter", 3],
    ]);
  });

  it("n'invente pas de saga pour un numéro isolé non corroboré", () => {
    expect(annotateSeries([r("Catch 22")])[0]).toMatchObject({ series: null, volume: null });
  });

  it("accepte un numéro isolé quand la source annonce une saga", () => {
    expect(annotateSeries([r("Cradle 4", { sourceSaysSeries: true })])[0]).toMatchObject({
      series: "Cradle",
      volume: 4,
    });
  });

  it("lit le tome dans le sous-titre et prend le titre comme saga", () => {
    expect(annotateSeries([r("Les Misérables", { subtitle: "Tome 2" })])[0]).toMatchObject({
      series: "Les Misérables",
      volume: 2,
    });
  });
});

it("un sous-titre ne cache pas le numéro", () => {
  const manga = ["One Piece 9 : Larmes", "One Piece. 56", "One Piece, tome 2"].map((title) => ({
    title,
    series: null as string | null,
    volume: null as number | null,
  }));
  expect(annotateSeries(manga).map(({ series, volume }) => [series, volume])).toEqual([
    ["One Piece", 9],
    ["One Piece", 56],
    ["One Piece", 2],
  ]);
});

it("une saga garde le même nom avec ou sans article", () => {
  expect(sagaKey("The Primal Hunter")).toBe(sagaKey("Primal hunter"));
  expect(sagaKey("L'Assassin royal")).toBe("assassin royal");
  expect(sagaKey("It")).toBe("it");
});
