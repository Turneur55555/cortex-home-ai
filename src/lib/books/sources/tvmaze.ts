import type { SagaHit, SagaStep } from "../types";

/** TVMaze : les séries et leurs saisons, sans clé. */
export const tvSearchUrl = (query: string) =>
  `https://api.tvmaze.com/search/shows?${new URLSearchParams({ q: query.trim().slice(0, 150) })}`;
export const tvSeasonsUrl = (ref: string) =>
  `https://api.tvmaze.com/shows/${ref.replace("tvmaze:", "")}/seasons`;

const text = (value: unknown) => (typeof value === "string" && value ? value : null);
const poster = (image: unknown) => text((image as { original?: unknown } | null)?.original);

export function parseTvSearch(raw: unknown): SagaHit[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap(({ show }: { show?: Record<string, unknown> }) => {
    const title = text(show?.name);
    if (!show || !title || typeof show.id !== "number") return [];
    const channel = (show.network ?? show.webChannel) as { name?: unknown } | null;
    return [
      {
        kind: "show" as const,
        ref: `tvmaze:${show.id}`,
        title,
        author: text(channel?.name),
        coverUrl: poster(show.image),
        isSaga: true,
        steps: [],
      },
    ];
  });
}

/** Une saison annoncée sans date n'est pas encore là : elle porte une année lointaine. */
const SOMEDAY = "9999";

export function parseTvSeasons(raw: unknown, show: Pick<SagaHit, "title" | "author" | "ref">) {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((season: Record<string, unknown>): SagaStep[] => {
    if (typeof season.number !== "number" || season.number < 1) return [];
    return [
      {
        externalId: `${show.ref}:${season.number}`,
        title: `${show.title}, saison ${season.number}`,
        volume: season.number,
        author: show.author,
        released: text(season.premiereDate) ?? SOMEDAY,
        length: typeof season.episodeOrder === "number" ? season.episodeOrder : null,
        isbn: null,
        coverUrl: poster(season.image),
      },
    ];
  });
}
