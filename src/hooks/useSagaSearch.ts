import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { groupBookResults, mergeSteps, stepsOfSaga } from "@/lib/books/bookSearch";
import { bnfSearchUrl, parseBnf } from "@/lib/books/sources/bnf";
import {
  ENTITIES_AT_ONCE,
  inventaireEntitiesUrl,
  inventairePartsUrl,
  inventaireSearchUrl,
  isbnUris,
  parseInventaireEntities,
  parseInventaireParts,
  parseInventaireSearch,
  parseIsbnCovers,
} from "@/lib/books/sources/inventaire";
import { openLibrarySearchUrl, parseOpenLibrary } from "@/lib/books/sources/openLibrary";
import {
  parseTvSearch,
  parseTvSeasons,
  tvSearchUrl,
  tvSeasonsUrl,
} from "@/lib/books/sources/tvmaze";
import {
  parseWikidataDetails,
  parseWikidataSearch,
  parseWikipediaPosters,
  wikidataDetailsUrl,
  wikidataSearchUrl,
  wikipediaPostersUrl,
  type WikidataHits,
} from "@/lib/books/sources/wikidata";
import type { SagaHit, SagaKind, SagaStep } from "@/lib/books/types";

const PATIENCE_MS = 10_000;
/** Pendant une recherche, une source lente ne fait pas attendre les autres plus longtemps. */
const SHORT_PATIENCE_MS = 5_000;

async function get(url: string, patience = PATIENCE_MS): Promise<Response> {
  const response = await fetch(url, { signal: AbortSignal.timeout(patience) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}
const getJson = async (url: string, patience?: number): Promise<unknown> =>
  (await get(url, patience)).json();

/** Interroge toutes les sources ; une panne n'en prive pas les autres, sauf si toutes tombent. */
async function bookSources(query: string, patience = PATIENCE_MS) {
  const [inventaire, bnf, openLibrary] = await Promise.allSettled([
    getJson(inventaireSearchUrl(query), patience).then(parseInventaireSearch),
    get(bnfSearchUrl(query), patience).then(async (response) => parseBnf(await response.text())),
    getJson(openLibrarySearchUrl(query), patience).then(parseOpenLibrary),
  ]);
  if ([inventaire, bnf, openLibrary].every(({ status }) => status === "rejected")) {
    throw new Error("La recherche ne répond pas.");
  }
  const found = inventaire.status === "fulfilled" ? inventaire.value : { series: [], works: [] };
  return {
    series: found.series,
    steps: [
      found.works,
      bnf.status === "fulfilled" ? bnf.value : [],
      openLibrary.status === "fulfilled" ? openLibrary.value : [],
    ],
  };
}

/** Les couvertures qui manquent, cherchées par ISBN. Sans réponse, la couverture dessinée suffit. */
async function withCovers(steps: SagaStep[]): Promise<SagaStep[]> {
  const isbns = steps.flatMap(({ coverUrl, isbn }) => (!coverUrl && isbn ? [isbn] : []));
  if (isbns.length === 0) return steps;
  const wanted = isbnUris(isbns.slice(0, ENTITIES_AT_ONCE));
  const covers = await getJson(inventaireEntitiesUrl(wanted), SHORT_PATIENCE_MS).then(
    parseIsbnCovers,
    () => new Map<string, string>(),
  );
  return steps.map((step) => ({
    ...step,
    coverUrl: step.coverUrl ?? covers.get(step.isbn ?? "") ?? null,
  }));
}

async function wikidataHits(kind: "movie" | "game", hits: WikidataHits, query?: string) {
  if (hits.items.length + hits.sagas.length === 0) return [];
  const found = parseWikidataDetails(
    await getJson(wikidataDetailsUrl(kind, hits)),
    kind,
    hits,
    query,
  );
  const articles = [
    ...new Set(found.flatMap(({ steps }) => steps.flatMap(({ article }) => article ?? []))),
  ];
  // Sans affiche, la couverture dessinée prend le relais : jamais une raison d'échouer.
  const posters =
    articles.length > 0
      ? await getJson(wikipediaPostersUrl(articles)).then(parseWikipediaPosters, () => null)
      : null;
  return found.map((hit): SagaHit => {
    const steps = hit.steps.map(({ article, ...step }) => ({
      ...step,
      coverUrl: (article && posters?.get(article)) || null,
    }));
    return { ...hit, steps, coverUrl: steps.find(({ coverUrl }) => coverUrl)?.coverUrl ?? null };
  });
}

export async function searchSagas(kind: SagaKind, query: string): Promise<SagaHit[]> {
  switch (kind) {
    case "book": {
      const { series, steps } = await bookSources(query, SHORT_PATIENCE_MS);
      const hits = groupBookResults(query, series, steps);
      const firsts = await withCovers(hits.flatMap((hit) => hit.steps.slice(0, 1)));
      const covers = new Map(firsts.map(({ externalId, coverUrl }) => [externalId, coverUrl]));
      return hits.map((hit) => ({
        ...hit,
        coverUrl: hit.coverUrl ?? covers.get(hit.steps[0]?.externalId ?? "") ?? null,
      }));
    }
    case "show":
      return parseTvSearch(await getJson(tvSearchUrl(query)));
    case "movie":
    case "game":
      return wikidataHits(
        kind,
        parseWikidataSearch(await getJson(wikidataSearchUrl(kind, query))),
        query,
      );
  }
}

type SagaRef = Pick<SagaHit, "kind" | "ref" | "title" | "author">;

async function inventaireSteps(ref: string): Promise<SagaStep[]> {
  const parts = parseInventaireParts(await getJson(inventairePartsUrl(ref)));
  const chunks: (typeof parts)[] = [];
  for (let i = 0; i < parts.length; i += ENTITIES_AT_ONCE) {
    chunks.push(parts.slice(i, i + ENTITIES_AT_ONCE));
  }
  const answers = await Promise.all(
    chunks.map(async (chunk) =>
      parseInventaireEntities(
        await getJson(inventaireEntitiesUrl(chunk.map(({ uri }) => uri))),
        chunk,
      ),
    ),
  );
  return answers.flat();
}

/** Toutes les étapes connues d'une saga, sorties ou annoncées. */
export async function loadSagaSteps(saga: SagaRef): Promise<SagaStep[]> {
  const { kind, ref, title } = saga;
  if (kind === "show") {
    return ref ? parseTvSeasons(await getJson(tvSeasonsUrl(ref)), saga) : [];
  }
  if (kind !== "book") {
    if (!ref) return [];
    const [hit] = await wikidataHits(kind, { items: [], sagas: [ref.replace("wd:", "")] });
    return hit?.steps ?? [];
  }
  const [parts, found] = await Promise.allSettled([
    ref ? inventaireSteps(ref) : Promise.resolve([]),
    bookSources(title).then(({ steps }) => stepsOfSaga(title, steps)),
  ]);
  if (parts.status === "rejected" && found.status === "rejected") throw found.reason;
  return withCovers(
    mergeSteps(
      parts.status === "fulfilled" ? parts.value : [],
      found.status === "fulfilled" ? found.value : [],
    ),
  );
}

/** Recherche au fil de la frappe. */
export function useSagaSearch(kind: SagaKind, query: string) {
  const wanted = query.trim();
  const [settled, setSettled] = useState(wanted);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(wanted), 400);
    return () => clearTimeout(timer);
  }, [wanted]);
  const search = useQuery({
    queryKey: ["saga-search", kind, settled.toLowerCase()],
    queryFn: () => searchSagas(kind, settled),
    enabled: settled.length >= 2,
    staleTime: 5 * 60_000,
    retry: false,
  });
  return {
    ...search,
    isSearching: wanted.length >= 2 && (search.isFetching || wanted !== settled),
  };
}

const memoryKey = (id: string) => `saga-steps:${id}`;
function remembered(id: string): SagaStep[] | undefined {
  try {
    return JSON.parse(localStorage.getItem(memoryKey(id)) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Les étapes d'une saga du joueur. Gardées sur l'appareil : hors connexion, le chemin reste entier.
 * Ce sont des données publiques (titres, années), rien du joueur.
 */
export function useSagaSteps(id: string | undefined, saga: SagaRef | undefined) {
  return useQuery({
    queryKey: ["saga-steps", id, saga?.ref],
    enabled: id !== undefined && saga !== undefined,
    queryFn: async () => {
      // Une source muette ce jour-là n'efface pas ce qu'on savait déjà.
      const steps = mergeSteps(await loadSagaSteps(saga!), remembered(id!) ?? []);
      try {
        localStorage.setItem(memoryKey(id!), JSON.stringify(steps));
      } catch {
        // Stockage plein ou refusé : le chemin se relira en ligne.
      }
      return steps;
    },
    placeholderData: () => (id ? remembered(id) : undefined),
    staleTime: 6 * 60 * 60_000,
    retry: 1,
  });
}
