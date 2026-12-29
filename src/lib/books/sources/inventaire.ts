import type { SagaStep } from "../types";

/** inventaire.io, libre et ouvert : les sagas de livres, leurs tomes dans l'ordre, les couvertures. */
const API = "https://inventaire.io/api";
/** Au plus dans une seule adresse. */
export const ENTITIES_AT_ONCE = 40;

export const inventaireSearchUrl = (query: string) =>
  `${API}/search?${new URLSearchParams({
    types: "works|series",
    search: query.trim().slice(0, 150),
    lang: "fr",
    limit: "60",
  })}`;
export const inventairePartsUrl = (uri: string) =>
  `${API}/entities/serie-parts?${new URLSearchParams({ uri })}`;
export const inventaireEntitiesUrl = (uris: readonly string[]) =>
  `${API}/entities/by-uris?${new URLSearchParams({
    uris: uris.join("|"),
    attributes: "labels|claims|image",
    lang: "fr",
  })}`;

const cover = (path: unknown): string | null =>
  typeof path === "string" && path.startsWith("/img/")
    ? `https://inventaire.io${path.replace("/img/entities/", "/img/entities/400x600/")}`
    : null;
const listOf = (raw: unknown, key: string): Record<string, unknown>[] => {
  const list = (raw as Record<string, unknown> | null)?.[key];
  return Array.isArray(list) ? list.filter((item) => item && typeof item === "object") : [];
};

const bare = { volume: null, author: null, released: null, length: null, isbn: null };

export function parseInventaireSearch(raw: unknown): {
  series: { ref: string; title: string; coverUrl: string | null }[];
  works: SagaStep[];
} {
  const found = listOf(raw, "results").filter(
    ({ uri, label }) => typeof uri === "string" && typeof label === "string" && label !== "",
  ) as { type: unknown; uri: string; label: string; image?: unknown }[];
  return {
    series: found
      .filter(({ type }) => type === "serie")
      .map(({ uri, label, image }) => ({ ref: uri, title: label, coverUrl: cover(image) })),
    works: found
      .filter(({ type }) => type === "work")
      .map(({ uri, label, image }) => ({
        ...bare,
        externalId: uri,
        title: label,
        coverUrl: cover(image),
      })),
  };
}

export interface SagaPart {
  uri: string;
  volume: number | null;
  released: string | null;
}

/** Les tomes numérotés ; à défaut de numéros, tous, dans l'ordre de parution. */
export function parseInventaireParts(raw: unknown): SagaPart[] {
  const parts = listOf(raw, "parts").flatMap(({ uri, ordinal, date }) =>
    typeof uri === "string"
      ? [
          {
            uri,
            volume: Number(ordinal) >= 1 ? Number(ordinal) : null,
            released: typeof date === "string" ? date : null,
          },
        ]
      : [],
  );
  const numbered = parts.filter(({ volume }) => volume !== null);
  if (numbered.length > 1) return numbered.sort((a, b) => a.volume! - b.volume!);
  return parts
    .sort((a, b) => (a.released ?? "9").localeCompare(b.released ?? "9"))
    .map((part, index) => ({ ...part, volume: index + 1 }));
}

export function parseInventaireEntities(raw: unknown, parts: readonly SagaPart[]): SagaStep[] {
  const entities = ((raw as { entities?: unknown } | null)?.entities ?? {}) as Record<
    string,
    { labels?: Record<string, string>; image?: { url?: unknown } } | undefined
  >;
  return parts.flatMap(({ uri, volume, released }) => {
    const entity = entities[uri];
    if (!entity) return [];
    // Sans titre français ni anglais, le numéro suffira.
    const { fr, en } = entity.labels ?? {};
    const title = fr ?? en ?? "";
    return [
      { ...bare, externalId: uri, title, volume, released, coverUrl: cover(entity.image?.url) },
    ];
  });
}

/** Les couvertures de l'édition exacte, par ISBN. */
export const isbnUris = (isbns: readonly string[]) => isbns.map((isbn) => `isbn:${isbn}`);
export function parseIsbnCovers(raw: unknown): Map<string, string> {
  const { entities = {}, redirects = {} } = (raw ?? {}) as {
    entities?: Record<string, { image?: { url?: unknown } } | undefined>;
    redirects?: Record<string, string>;
  };
  const covers = new Map<string, string>();
  for (const [uri, entity] of Object.entries(redirects)) {
    const image = cover(entities[entity]?.image?.url);
    if (image) covers.set(uri.replace("isbn:", ""), image);
  }
  return covers;
}
