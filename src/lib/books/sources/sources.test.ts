import { describe, expect, it } from "vitest";
import { bnfSearchUrl, parseBnf } from "./bnf";
import {
  parseInventaireEntities,
  parseInventaireParts,
  parseInventaireSearch,
  parseIsbnCovers,
} from "./inventaire";
import { openLibrarySearchUrl, parseOpenLibrary } from "./openLibrary";
import { parseTvSearch, parseTvSeasons } from "./tvmaze";
import {
  parseWikidataDetails,
  parseWikidataSearch,
  parseWikipediaPosters,
  wikidataSearchUrl,
} from "./wikidata";

describe("la Bibliothèque nationale", () => {
  const record = (fields: string) =>
    `<srw:record><oai_dc:dc xmlns:dc="x">${fields}</oai_dc:dc></srw:record>`;
  it("lit le titre sans ses mentions, l'auteur à l'endroit, l'année, les pages et l'ISBN", () => {
    const xml =
      record(
        "<dc:identifier>http://catalogue.bnf.fr/ark:/12148/cb1</dc:identifier><dc:title>Primal hunter. Tome 2 / Zogarth ; traduit de l'anglais</dc:title><dc:creator>Zogarth. Auteur du texte</dc:creator><dc:date>2025</dc:date><dc:identifier>ISBN 9782487700055</dc:identifier><dc:format>1 vol. (726 p.) ; 19 cm</dc:format>",
      ) +
      record(
        "<dc:title>Dune (Éd. revue et corrigée) Frank Herbert</dc:title><dc:creator>Herbert, Frank (1920-1986). Auteur du texte</dc:creator><dc:format>1 volume/633 pages ; 20 cm</dc:format>",
      ) +
      record("<dc:date>2026</dc:date>");
    expect(parseBnf(xml)).toMatchObject([
      {
        externalId: "bnf:cb1",
        title: "Primal hunter. Tome 2",
        author: "Zogarth",
        released: "2025",
        length: 726,
        isbn: "9782487700055",
      },
      { title: "Dune", author: "Frank Herbert", released: null, length: 633 },
    ]);
  });

  it("cherche par ISBN, ou par titre sans l'article anglais", () => {
    const asked = (query: string) => new URL(bnfSearchUrl(query)).searchParams.get("query");
    expect(asked("978-2-07-061288-8")).toBe('bib.isbn adj "9782070612888"');
    expect(asked('The Primal "Hunter')).toBe(
      'bib.title all "Primal  Hunter" and bib.doctype any "a"',
    );
  });
});

describe("inventaire.io", () => {
  it("sépare les sagas des livres et agrandit les couvertures", () => {
    const found = parseInventaireSearch({
      results: [
        { type: "serie", uri: "inv:s", label: "Primal Hunter" },
        { type: "work", uri: "inv:2", label: "Primal hunter Tome 2", image: "/img/entities/abc" },
        { type: "work", uri: "inv:x", label: "" },
      ],
    });
    expect(found.series).toEqual([{ ref: "inv:s", title: "Primal Hunter", coverUrl: null }]);
    expect(found.works).toMatchObject([
      { externalId: "inv:2", coverUrl: "https://inventaire.io/img/entities/400x600/abc" },
    ]);
  });

  it("garde les tomes numérotés, dans l'ordre, sans les hors-série", () => {
    const parts = parseInventaireParts({
      parts: [
        { uri: "b", ordinal: "2", date: "1998" },
        { uri: "a", ordinal: "1", date: "1997-06-26" },
        { uri: "prequel", ordinal: "0.5", date: "2008" },
        { uri: "theatre", date: "2016" },
      ],
    });
    expect(parts.map(({ uri }) => uri)).toEqual(["a", "b"]);
    const steps = parseInventaireEntities(
      { entities: { a: { labels: { fr: "Le premier" } }, b: { labels: { ja: "二" } } } },
      parts,
    );
    expect(steps.map(({ title, volume }) => [title, volume])).toEqual([
      ["Le premier", 1],
      ["", 2],
    ]);
  });

  it("sans numéros, l'ordre de parution en donne", () => {
    const parts = parseInventaireParts({
      parts: [
        { uri: "b", date: "2004" },
        { uri: "a", date: "2001" },
      ],
    });
    expect(parts.map(({ uri, volume }) => [uri, volume])).toEqual([
      ["a", 1],
      ["b", 2],
    ]);
  });

  it("retrouve une couverture par ISBN", () => {
    const covers = parseIsbnCovers({
      entities: { "inv:1": { image: { url: "/img/entities/abc" } }, "inv:2": { image: {} } },
      redirects: { "isbn:978": "inv:1", "isbn:979": "inv:2" },
    });
    expect([...covers]).toEqual([["978", "https://inventaire.io/img/entities/400x600/abc"]]);
  });
});

it("Open Library : une fiche sans titre est ignorée", () => {
  expect(openLibrarySearchUrl("le petit prince")).toContain("q=le+petit+prince");
  const found = parseOpenLibrary({
    docs: [
      {
        key: "/works/OL1W",
        title: "Dune",
        author_name: ["Frank Herbert"],
        first_publish_year: 1965,
        cover_i: 123,
      },
      { title: "" },
      null,
    ],
  });
  expect(found).toMatchObject([
    { title: "Dune", released: "1965", coverUrl: "https://covers.openlibrary.org/b/id/123-L.jpg" },
  ]);
});

describe("TVMaze", () => {
  it("une série, puis ses saisons ; celle qui n'a pas de date est annoncée", () => {
    const [show] = parseTvSearch([
      { show: { id: 7, name: "Severance", webChannel: { name: "Apple TV" }, image: null } },
      { show: { name: "Sans numéro" } },
    ]);
    expect(show).toMatchObject({ ref: "tvmaze:7", title: "Severance", author: "Apple TV" });
    const seasons = parseTvSeasons(
      [
        { number: 1, premiereDate: "2022-02-18", episodeOrder: 9 },
        { number: 2, premiereDate: null, episodeOrder: null },
        { number: 0 },
      ],
      show,
    );
    expect(seasons).toMatchObject([
      { externalId: "tvmaze:7:1", volume: 1, released: "2022-02-18", length: 9 },
      { volume: 2, released: "9999", length: null },
    ]);
  });
});

describe("Wikidata", () => {
  const row = (values: Record<string, string>) =>
    Object.fromEntries(
      Object.entries(values).map(([key, value]) => [
        key,
        { value: /^Q\d+$/.test(value) ? `http://www.wikidata.org/entity/${value}` : value },
      ]),
    );
  const answer = (rows: Record<string, string>[]) => ({ results: { bindings: rows.map(row) } });
  const hits = { items: ["Q1", "Q9"], sagas: ["Q100"] };

  it("ne laisse pas les mots cherchés sortir de leur question", () => {
    const query = new URL(wikidataSearchUrl("movie", 'x" } DROP')).searchParams.get("query");
    expect(query).toContain('"x DROP haswbstatement:P31=Q11424"');
  });

  it("garde les résultats dans l'ordre de pertinence", () => {
    expect(
      parseWikidataSearch(
        answer([
          { hit: "Q2", rank: "3" },
          { hit: "Q1", rank: "0", saga: "Q100" },
          { hit: "Q1", rank: "0", saga: "Q200" },
        ]),
      ),
    ).toEqual({ items: ["Q1", "Q2"], sagas: ["Q100", "Q200"] });
  });

  it("une saga dans son ordre, et un film de la saga n'est pas proposé une seconde fois seul", () => {
    const saga = { saga: "Q100", sagaLabel: "série de films Iron Man" };
    const found = parseWikidataDetails(
      answer([
        {
          ...saga,
          item: "Q2",
          itemLabel: "Iron Man 2",
          ordinal: "2",
          date: "2010-04-29T00:00:00Z",
        },
        { ...saga, item: "Q1", itemLabel: "Iron Man", ordinal: "1", length: "126", article: "IM" },
        { ...saga, item: "Q3", itemLabel: "Making-of" },
        { item: "Q1", itemLabel: "Iron Man" },
        { item: "Q9", itemLabel: "Man of Iron" },
      ]),
      "movie",
      hits,
      "iron man",
    );
    expect(found.map(({ title, isSaga }) => [title, isSaga])).toEqual([
      ["Iron Man", true],
      ["Man of Iron", false],
    ]);
    expect(found[0].steps).toMatchObject([
      { title: "Iron Man", volume: 1, length: 126, article: "IM" },
      { title: "Iron Man 2", volume: 2, released: "2010-04-29" },
    ]);
  });

  it("les affiches suivent les redirections de Wikipédia", () => {
    const posters = parseWikipediaPosters({
      query: {
        redirects: [{ from: "IM3", to: "Iron Man 3" }],
        pages: [{ title: "Iron Man 3", thumbnail: { source: "https://x/a.jpg" } }, { title: "Y" }],
      },
    });
    expect(posters.get("IM3")).toBe("https://x/a.jpg");
    expect(posters.size).toBe(2);
  });
});
