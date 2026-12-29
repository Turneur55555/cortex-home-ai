import type { SagaStep } from "../types";

/** Le catalogue de la Bibliothèque nationale : chaque tome paru en France, son année, ses pages. */
export function bnfSearchUrl(query: string): string {
  const isbn = query.replace(/[\s-]/g, "");
  // Les titres français n'ont pas gardé l'article anglais (« Primal hunter »).
  const words = query
    .replace(/["\\]/g, " ")
    .trim()
    .replace(/^the\s+/i, "")
    .slice(0, 150);
  const params = new URLSearchParams({
    version: "1.2",
    operation: "searchRetrieve",
    query: /^\d{9,13}[\dxX]?$/.test(isbn)
      ? `bib.isbn adj "${isbn}"`
      : `bib.title all "${words}" and bib.doctype any "a"`,
    recordSchema: "dublincore",
    maximumRecords: "60",
  });
  return `https://catalogue.bnf.fr/api/SRU?${params}`;
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};
const decode = (text: string) =>
  text.replace(/&(?:amp|lt|gt|quot|apos);/g, (entity) => ENTITIES[entity]).trim();

const fields = (record: string, name: string): string[] =>
  [...record.matchAll(new RegExp(`<dc:${name}[^>]*>([^<]*)</dc:${name}>`, "g"))].map((m) =>
    decode(m[1]),
  );

/** « Herbert, Frank (1920-1986). Auteur du texte » → « Frank Herbert ». */
function authorOf(creator: string | undefined): string | null {
  if (!creator) return null;
  const [name] = creator.split(/\s*\(|\.\s+(?=[A-ZÉ][a-zé]{3})/);
  const [last, first] = name.split(/,\s*/);
  return (first ? `${first} ${last}` : last).trim() || null;
}

export function parseBnf(xml: string): SagaStep[] {
  return [...xml.matchAll(/<oai_dc:dc[\s\S]*?<\/oai_dc:dc>/g)].flatMap(([record]) => {
    // « Primal hunter. Tome 2 / Zogarth ; traduit par… », « Dune (Éd. revue) Frank Herbert » : le titre
    // s'arrête à la barre, ou à la mention d'édition.
    const title = fields(record, "title")[0]
      ?.split(/\s+\/\s+|\s+\((?=Nouv|[ÉE]d|Réimpr|\d)/)[0]
      .trim();
    if (!title) return [];
    const ids = fields(record, "identifier");
    const isbn = ids.find((id) => id.startsWith("ISBN"))?.slice(5) ?? null;
    const pages = fields(record, "format")
      .join(" ")
      .match(/(\d+)\s*p(?:\.|ages)/)?.[1];
    return [
      {
        externalId: `bnf:${ids[0]?.split("/").at(-1) ?? title}`,
        title,
        volume: null,
        author: authorOf(fields(record, "creator")[0]),
        released: fields(record, "date")[0]?.match(/\d{4}/)?.[0] ?? null,
        length: pages ? Number(pages) : null,
        isbn,
        coverUrl: null,
      },
    ];
  });
}
