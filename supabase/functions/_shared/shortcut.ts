// Ce qu'un raccourci de l'iPhone envoie : du texte, une mesure par ligne. Aucun réseau ici, tout est testé.

/** Un envoi mal réglé : le message dit quoi corriger dans le raccourci. */
export class BadShortcut extends Error {}

/** Mois français et anglais, sans accents. */
const MONTHS = [
  /^jan/,
  /^fe[vb]/,
  /^mar/,
  /^a[vp]r/,
  /^ma[iy]/,
  /^jui?n/,
  /^jui?l/,
  /^a(ou|ug)/,
  /^sep/,
  /^oct/,
  /^nov/,
  /^dec/,
];
const monthOf = (word: string) => MONTHS.findIndex((start) => start.test(word)) + 1;

/** Avance du fuseau sur l'heure universelle, à cet instant. */
function offsetMs(at: number, timeZone: string): number {
  const read = (timeZone: string) =>
    new Date(at).toLocaleString("en-US", { timeZone, hourCycle: "h23" });
  return Date.parse(read(timeZone)) - Date.parse(read("UTC"));
}

const plain = (raw: string) =>
  raw.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").toLowerCase();

interface WrittenDay {
  ymd: [number, number, number];
  /** Le morceau de texte qui portait la date. */
  found: string;
}

/** La date écrite. Le 31 février ou un mois inconnu glisseraient sur une autre : `null`. */
function readDay(text: string): WrittenDay | null {
  const day = matchDay(text);
  if (!day) return null;
  const [y, m, d] = day.ymd;
  const real = m >= 1 && m <= 12 && new Date(Date.UTC(y, m - 1, d)).getUTCDate() === d;
  return real ? day : null;
}

function matchDay(text: string): WrittenDay | null {
  let m = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return { ymd: [Number(m[1]), Number(m[2]), Number(m[3])], found: m[0] };
  // « 26 déc. 2026 », « 1er janvier 2027 »
  m = text.match(/(\d{1,2})(?:er)? ([a-z]+)\.? (\d{4})/);
  if (m) return { ymd: [Number(m[3]), monthOf(m[2]), Number(m[1])], found: m[0] };
  // « Dec 26, 2026 »
  m = text.match(/([a-z]+)\.? (\d{1,2}),? (\d{4})/);
  if (m) return { ymd: [Number(m[3]), monthOf(m[1]), Number(m[2])], found: m[0] };
  // « 26/12/2026 »
  m = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return { ymd: [Number(m[3]), Number(m[2]), Number(m[1])], found: m[0] };
  return null;
}

/** Une date écrite par l'iPhone → l'instant exact ; sans heure, midi. Illisible : `null`. */
export function parseMoment(raw: string, timeZone: string): Date | null {
  const text = plain(raw);
  const day = readDay(text);
  if (!day) return null;
  const [y, m, d] = day.ymd;
  const clock = text
    .replace(day.found, "")
    .match(/(\d{1,2}) ?[:h] ?(\d{2})(?::(\d{2})(?:\.\d+)?)? ?([ap]m|z|[+-]\d{2}:?\d{2})?/);
  const [, h = "12", min = "0", s = "0", suffix = ""] = clock ?? [];
  const hour = /^[ap]m$/.test(suffix) ? (Number(h) % 12) + (suffix === "pm" ? 12 : 0) : Number(h);

  const wall = Date.UTC(y, m - 1, d, hour, Number(min), Number(s));
  if (suffix === "z") return new Date(wall);
  const zone = suffix.match(/^([+-])(\d{2}):?(\d{2})$/);
  if (zone) {
    const minutes = Number(zone[2]) * 60 + Number(zone[3]);
    return new Date(wall - (zone[1] === "-" ? -1 : 1) * minutes * 60_000);
  }
  // Deux passes : la nuit du changement d'heure, l'avance n'est pas la même avant et après.
  return new Date(wall - offsetMs(wall - offsetMs(wall, timeZone), timeZone));
}

/** Le jour écrit par l'iPhone (AAAA-MM-JJ), à son heure à lui. Illisible : `null`. */
export function parseDay(raw: string): string | null {
  const day = readDay(plain(raw));
  return (
    day && new Date(Date.UTC(day.ymd[0], day.ymd[1] - 1, day.ymd[2])).toISOString().slice(0, 10)
  );
}

/** Un champ reçu, une mesure par ligne : texte, nombre ou liste. */
export function linesOf(field: unknown): string[] {
  if (Array.isArray(field)) return field.flatMap(linesOf);
  if (typeof field !== "string" && typeof field !== "number") return [];
  return String(field)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}
