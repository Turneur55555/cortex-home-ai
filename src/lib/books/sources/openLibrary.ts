import type { SagaStep } from "../types";

/** Open Library : le secours, surtout pour les livres en anglais. */
export const openLibrarySearchUrl = (query: string) =>
  `https://openlibrary.org/search.json?${new URLSearchParams({
    q: query.trim().slice(0, 200),
    limit: "20",
    fields: "key,title,author_name,first_publish_year,number_of_pages_median,isbn,cover_i",
  })}`;

const first = (value: unknown): string | null =>
  Array.isArray(value) && typeof value[0] === "string" ? value[0] : null;

/** Les documents sans titre sont ignorés. */
export function parseOpenLibrary(raw: unknown): SagaStep[] {
  const docs = (raw as { docs?: unknown } | null)?.docs;
  if (!Array.isArray(docs)) return [];
  return docs.flatMap((doc: Record<string, unknown> | null) => {
    if (!doc || typeof doc.title !== "string" || !doc.title.trim()) return [];
    const { key, title, first_publish_year: year, number_of_pages_median: pages, cover_i } = doc;
    return [
      {
        externalId: typeof key === "string" ? `ol:${key}` : `ol:${title}`,
        title: title.trim(),
        volume: null,
        author: first(doc.author_name),
        released: typeof year === "number" ? String(year) : null,
        length: typeof pages === "number" ? pages : null,
        isbn: first(doc.isbn),
        coverUrl:
          typeof cover_i === "number"
            ? `https://covers.openlibrary.org/b/id/${cover_i}-L.jpg`
            : null,
      },
    ];
  });
}
