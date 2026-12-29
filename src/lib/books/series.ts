/**
 * Détection saga / tome à partir d'un titre de livre. Logique pure.
 *
 * Deux niveaux de confiance :
 * - motifs explicites (« Tome 2 », « T.3 », « Vol. 4 », « Book 5 », « (Saga, #2) ») : fiables seuls ;
 * - numéro en fin de titre (« The Primal Hunter 2 ») : ambigu (« Catch 22 »), donc
 *   seulement accepté s'il est corroboré (même base vue ailleurs, ou source qui annonce une saga).
 */

type SeriesGuess = { series: string; volume: number };

const VOLUME_WORD = String.raw`(?:tome|t\.?|vol(?:ume)?\.?|book|livre|part(?:ie)?|episode|épisode|cycle|n°|no\.?)`;
const NUM = String.raw`(\d{1,4}(?:[.,]\d)?)`;

const toNumber = (s: string): number | null => {
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 9999 ? n : null;
};

const tidySeries = (s: string): string =>
  s
    // « Primal Hunter (Light Novel) » : la précision d'une édition n'est pas le nom de la saga.
    .replace(/\s*\([^)]*\)\s*$/u, "")
    .replace(/[\s,:;\-–—.([]+$/u, "")
    .replace(/^[\s,:;\-–—.)]+/u, "")
    .trim();

/** Motifs explicites. Renvoie null si rien de sûr. */
export function parseExplicitVolume(text: string): SeriesGuess | null {
  const t = text.trim();
  // « Titre (Saga, #2) » / « Titre (Saga #2) » / « Titre (Saga, Tome 2) »
  const paren = t.match(
    new RegExp(String.raw`\(([^()]+?)[\s,]*(?:#|${VOLUME_WORD}\s*)${NUM}\)\s*$`, "iu"),
  );
  if (paren) {
    const volume = toNumber(paren[2]);
    const series = tidySeries(paren[1]);
    if (volume != null && series) return { series, volume };
  }
  // « Saga, Tome 2 : sous-titre » / « Saga T02 » / « Saga - Book 3 »
  const word = t.match(new RegExp(String.raw`^(.+?)[\s,:\-–—.]*\b${VOLUME_WORD}\s*${NUM}\b`, "iu"));
  if (word) {
    const volume = toNumber(word[2]);
    const series = tidySeries(word[1]);
    if (volume != null && series) return { series, volume };
  }
  // « Saga #2 »
  const hash = t.match(new RegExp(String.raw`^(.+?)\s*#\s*${NUM}\b`, "u"));
  if (hash) {
    const volume = toNumber(hash[2]);
    const series = tidySeries(hash[1]);
    if (volume != null && series) return { series, volume };
  }
  // « One Piece. 36, Justice no 9 » : la forme de la Bibliothèque nationale.
  const library = t.match(/^(.+?)\.\s+(\d{1,3})(?:,\s|$)/u);
  if (library) return { series: tidySeries(library[1]), volume: Number(library[2]) };
  return null;
}

/** Sous-titre réduit au numéro : « Tome 2 », « Vol. 3 », « Book 4 ». */
function parseBareVolume(text: string): number | null {
  const m = text.trim().match(new RegExp(String.raw`^${VOLUME_WORD}\s*${NUM}$`, "iu"));
  return m ? toNumber(m[1]) : null;
}

/** « The Primal Hunter 2 » → { base: "The Primal Hunter", volume: 2 } (sans garantie : à corroborer). */
export function parseTrailingNumber(text: string): { base: string; volume: number } | null {
  const m = text.trim().match(/^(.*\p{L}.*?)\s+(\d{1,3})$/u);
  if (!m) return null;
  const volume = toNumber(m[2]);
  const base = tidySeries(m[1]);
  if (volume == null || volume < 1 || volume > 99 || !base) return null;
  return { base, volume };
}

export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

type Annotatable = {
  title: string;
  subtitle?: string | null;
  series: string | null;
  volume: number | null;
  /** La source annonce une saga . */
  sourceSaysSeries?: boolean;
};

/**
 * Complète `series`/`volume` d'une liste de résultats, en corroborant les numéros de fin de titre
 * entre eux : « The Primal Hunter », « The Primal Hunter 2 », « The Primal Hunter 3 » → une saga.
 */
export function annotateSeries<T extends Annotatable>(items: readonly T[]): T[] {
  // « One Piece 9 : Larmes », « One Piece. 36, Justice » : le sous-titre ne cache pas le numéro.
  const trailing = items.map((i) => parseTrailingNumber(i.title.split(/\s*[:,]\s/)[0]));
  const baseCount = new Map<string, number>();
  items.forEach((i, idx) => {
    const base = trailing[idx]?.base ?? i.title;
    const k = norm(base);
    baseCount.set(k, (baseCount.get(k) ?? 0) + 1);
  });

  return items.map((item, idx) => {
    if (item.series && item.volume != null) return item;
    const explicit =
      parseExplicitVolume(item.title) ??
      (item.subtitle ? parseExplicitVolume(item.subtitle) : null);
    if (explicit) {
      return {
        ...item,
        series: item.series ?? explicit.series,
        volume: item.volume ?? explicit.volume,
      };
    }
    // Sous-titre réduit au numéro (« Tome 2 ») : la saga est le titre.
    const bare = item.subtitle ? parseBareVolume(item.subtitle) : null;
    if (bare != null) {
      return {
        ...item,
        series: item.series ?? tidySeries(item.title),
        volume: item.volume ?? bare,
      };
    }
    const tr = trailing[idx];
    if (tr && (item.sourceSaysSeries || (baseCount.get(norm(tr.base)) ?? 0) >= 2)) {
      return { ...item, series: item.series ?? tr.base, volume: item.volume ?? tr.volume };
    }
    // Titre nu d'une saga corroborée (« The Primal Hunter » au milieu des tomes 2 et 3).
    if (
      !item.series &&
      (baseCount.get(norm(item.title)) ?? 0) >= 2 &&
      trailing.some((t) => t && norm(t.base) === norm(item.title))
    ) {
      return { ...item, series: item.title };
    }
    return item;
  });
}

/** Une saga se reconnaît à son nom, article en moins : « The Primal Hunter » est « Primal Hunter ». */
export const sagaKey = (title: string): string =>
  norm(title.replace(/\([^)]*\)/g, "")).replace(/^(?:the|le|la|les|l|un|une)\s+(?=\S)/, "");
