import { sagaKey } from "../series";
import type { SagaHit, SagaStep } from "../types";

/** Wikidata : les films et les jeux, leurs titres français et leur ordre dans une saga. */
type WikidataKind = "movie" | "game";
const CLASS: Record<WikidataKind, string> = { movie: "Q11424", game: "Q7889" };

const sparqlUrl = (query: string) =>
  `https://query.wikidata.org/sparql?${new URLSearchParams({
    format: "json",
    query: query.replace(/\s+/g, " "),
  })}`;

/** D'abord ce qui porte ce nom, avec sa saga. Deux petites questions vont cent fois plus vite qu'une. */
export function wikidataSearchUrl(kind: WikidataKind, query: string): string {
  const words = query
    .replace(/["\\{}<>|]/g, " ")
    .trim()
    .slice(0, 120);
  return sparqlUrl(`SELECT ?hit ?rank ?saga WHERE {
    hint:Query hint:optimizer "None".
    SERVICE wikibase:mwapi {
      bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "Search";
        mwapi:srsearch "${words} haswbstatement:P31=${CLASS[kind]}"; mwapi:srlimit "20".
      ?title wikibase:apiOutput mwapi:title. ?rank wikibase:apiOrdinal true.
    }
    BIND(IRI(CONCAT("http://www.wikidata.org/entity/", ?title)) AS ?hit)
    OPTIONAL { ?hit wdt:P179 ?saga. }
  } LIMIT 100`);
}

export interface WikidataHits {
  items: string[];
  sagas: string[];
}

const MAX_ITEMS = 12;
const MAX_SAGAS = 6;

type Row = Record<string, string | undefined>;
function rowsOf(raw: unknown): Row[] {
  const bindings = (raw as { results?: { bindings?: unknown } } | null)?.results?.bindings;
  if (!Array.isArray(bindings)) return [];
  return bindings.map((binding: Record<string, { value: string }>) =>
    Object.fromEntries(
      Object.entries(binding).map(([key, { value }]) => [
        key,
        value.replace("http://www.wikidata.org/entity/", ""),
      ]),
    ),
  );
}

export function parseWikidataSearch(raw: unknown): WikidataHits {
  const rows = rowsOf(raw).sort((a, b) => Number(a.rank) - Number(b.rank));
  const distinct = (key: "hit" | "saga") => [
    ...new Set(rows.flatMap((row) => (row[key]?.startsWith("Q") ? [row[key]!] : []))),
  ];
  return {
    items: distinct("hit").slice(0, MAX_ITEMS),
    sagas: distinct("saga").slice(0, MAX_SAGAS),
  };
}

/** Puis le détail : chaque film trouvé, et tous ceux de ses sagas. */
export function wikidataDetailsUrl(kind: WikidataKind, { items, sagas }: WikidataHits): string {
  const values = (ids: readonly string[]) => ids.map((id) => `wd:${id}`).join(" ");
  return sparqlUrl(`SELECT ?saga ?sagaLabel ?item ?itemLabel ?article
      (MIN(?place) AS ?ordinal) (MIN(?day) AS ?date) (MIN(?minutes) AS ?length) WHERE {
    { VALUES ?saga { ${values(sagas)} }
      ?item p:P179 ?in. ?in ps:P179 ?saga. ?item wdt:P31 wd:${CLASS[kind]}.
      OPTIONAL { ?in pq:P1545 ?place. } }
    UNION { VALUES ?item { ${values(items)} } }
    OPTIONAL { ?item wdt:P577 ?day. }
    OPTIONAL { ?item wdt:P2047 ?minutes. }
    OPTIONAL { ?page schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>;
      schema:name ?article. }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en,mul". }
  } GROUP BY ?saga ?sagaLabel ?item ?itemLabel ?article LIMIT 600`);
}

/** Une étape, et la page Wikipédia où trouver son affiche. */
type Illustrated = SagaStep & { article: string | null };

function stepOf(row: Row): Illustrated {
  const ordinal = Number(row.ordinal);
  const minutes = Math.round(Number(row.length));
  return {
    externalId: `wd:${row.item}`,
    title: row.itemLabel ?? "",
    volume: Number.isInteger(ordinal) && ordinal > 0 ? ordinal : null,
    author: null,
    released: /^\d{4}-/.test(row.date ?? "") ? row.date!.slice(0, 10) : null,
    length: minutes > 0 ? minutes : null,
    isbn: null,
    coverUrl: null,
    article: row.article ?? null,
  };
}

/** Dans l'ordre de la saga quand elle en a un, sinon dans l'ordre de sortie ; numérotées de 1 à n. */
function inOrder(steps: readonly Illustrated[]): Illustrated[] {
  const numbered = steps.filter(({ volume }) => volume !== null);
  const kept = numbered.length > 1 ? numbered : steps.filter(({ released }) => released !== null);
  return [...kept]
    .sort(
      (a, b) =>
        (numbered.length > 1 ? a.volume! - b.volume! : 0) ||
        (a.released ?? "9").localeCompare(b.released ?? "9"),
    )
    .map((step, index) => ({ ...step, volume: index + 1 }));
}

/** « série de films Iron Man » → « Iron Man ». */
function tidyTitle(label: string): string {
  const title = label.replace(
    /^(?:série|saga|trilogie|franchise) de (?:films|jeux(?: vidéo)?)\s+(?:sur\s+|de\s+)?/i,
    "",
  );
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/** Plus long que cela, c'est un classement (« les 100 meilleurs films ») et non une saga. */
const MAX_SAGA = 60;

/** Le plus proche des mots cherchés d'abord ; à égalité, une saga avant une œuvre seule. */
export function parseWikidataDetails(
  raw: unknown,
  kind: WikidataKind,
  { items, sagas }: WikidataHits,
  query = "",
): (Omit<SagaHit, "steps"> & { steps: Illustrated[] })[] {
  // Un titre sans nom lisible revient avec son seul numéro (« Q123 »).
  const rows = rowsOf(raw).filter(({ itemLabel }) => itemLabel && !/^Q\d+$/.test(itemLabel));
  const found = sagas.flatMap((id) => {
    const members = rows.filter((row) => row.saga === id);
    const steps = inOrder(members.map(stepOf));
    const title = members[0]?.sagaLabel;
    if (steps.length < 2 || steps.length > MAX_SAGA || !title || /^Q\d+$/.test(title)) return [];
    return [
      {
        kind,
        ref: `wd:${id}`,
        title: tidyTitle(title),
        author: null,
        coverUrl: null,
        isSaga: true,
        steps,
      },
    ];
  });
  const wanted = sagaKey(query);
  const closeness = ({ title }: Pick<SagaHit, "title">) =>
    sagaKey(title) === wanted ? 0 : sagaKey(title).includes(wanted) ? 1 : 2;
  const inSaga = new Set(found.flatMap(({ steps }) => steps.map(({ externalId }) => externalId)));
  const alone = items.flatMap((id) => {
    if (inSaga.has(`wd:${id}`)) return [];
    const row = rows.find(({ item, saga }) => item === id && !saga);
    if (!row) return [];
    const step = { ...stepOf(row), volume: null };
    return [
      {
        kind,
        ref: null,
        title: step.title,
        author: null,
        coverUrl: null,
        isSaga: false,
        steps: [step],
      },
    ];
  });
  return [...found, ...alone].sort((a, b) => closeness(a) - closeness(b));
}

/** Les affiches : Wikidata n'en a pas, l'article anglais si. */
export const wikipediaPostersUrl = (articles: readonly string[]) =>
  `https://en.wikipedia.org/w/api.php?${new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    origin: "*",
    redirects: "1",
    prop: "pageimages",
    piprop: "thumbnail",
    pithumbsize: "400",
    pilicense: "any",
    pilimit: "50",
    titles: articles.slice(0, 50).join("|"),
  })}`;

export function parseWikipediaPosters(raw: unknown): Map<string, string> {
  const query = (raw as { query?: Record<string, unknown> } | null)?.query;
  const posters = new Map<string, string>();
  if (!Array.isArray(query?.pages)) return posters;
  for (const page of query.pages as { title?: string; thumbnail?: { source?: string } }[]) {
    if (page.title && page.thumbnail?.source) posters.set(page.title, page.thumbnail.source);
  }
  for (const { from, to } of (query.redirects ?? []) as { from: string; to: string }[]) {
    const image = posters.get(to);
    if (image) posters.set(from, image);
  }
  return posters;
}
