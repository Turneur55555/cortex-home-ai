// Les mesures envoyées par l'app Raccourcis de l'iPhone : aucun réseau ici, tout est testé.
//
// Raccourcis envoie du texte, une mesure par ligne, dans le format de l'iPhone : « 74,3 »,
// « 74.30000305 kg », « 26 déc. 2026 à 07:12 », « 2026-12-26T07:12:00+01:00 ».

/** Les bornes de la saisie à la main : `src/lib/fitness/weightLog.ts`, qu'on ne peut pas importer. */
export const WEIGHT_MIN_KG = 30;
export const WEIGHT_MAX_KG = 300;
/** Plus vieille, une mesure relève de l'import complet d'Apple Santé. */
const MAX_AGE_DAYS = 90;

export interface Sample {
  value: number;
  at: Date;
  /** Le jour de la mesure, à l'heure de l'iPhone (AAAA-MM-JJ). */
  date: string;
}

export interface WeighIn {
  date: string;
  weight: number;
  body_fat?: number;
}

/** Un envoi mal réglé : le message dit quoi corriger dans le raccourci. */
export class BadShortcut extends Error {}

const round1 = (n: number) => Math.round(n * 10) / 10;
const within = (n: number, min: number, max: number) => (n >= min && n <= max ? n : null);

/** « 74,3 », « 74.30000305 kg » → des kilos, au dixième. Autre unité ou hors bornes : `null`. */
export function parseKg(text: string): number | null {
  const found = text.match(/^(\d+(?:[.,]\d+)?)\s*(?:kg)?$/i);
  if (!found) return null;
  return within(round1(Number(found[1].replace(",", "."))), WEIGHT_MIN_KG, WEIGHT_MAX_KG);
}

/** « 17,5 », « 17.5 % », ou « 0,175 » : Santé compte aussi en fraction. */
export function parsePercent(text: string): number | null {
  const found = text.match(/^(\d+(?:[.,]\d+)?)\s*%?$/);
  if (!found) return null;
  const value = Number(found[1].replace(",", "."));
  return within(round1(value <= 1 ? value * 100 : value), 1, 70);
}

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

/** Le jour d'un instant dans un fuseau (AAAA-MM-JJ). */
const dayIn = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);

/** Avance du fuseau sur l'heure universelle, à cet instant. */
function offsetMs(at: number, timeZone: string): number {
  const read = (timeZone: string) =>
    new Date(at).toLocaleString("en-US", { timeZone, hourCycle: "h23" });
  return Date.parse(read(timeZone)) - Date.parse(read("UTC"));
}

/** Année, mois, jour, et le morceau de texte qui les portait. */
function readDay(text: string): { ymd: [number, number, number]; found: string } | null {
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
  const text = raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
  const day = readDay(text);
  if (!day) return null;
  const [y, m, d] = day.ymd;
  const clock = text
    .replace(day.found, "")
    .match(/(\d{1,2}) ?[:h] ?(\d{2})(?::(\d{2})(?:\.\d+)?)? ?([ap]m|z|[+-]\d{2}:?\d{2})?/);
  const [, h = "12", min = "0", s = "0", suffix = ""] = clock ?? [];
  const hour = /^[ap]m$/.test(suffix) ? (Number(h) % 12) + (suffix === "pm" ? 12 : 0) : Number(h);

  const wall = Date.UTC(y, m - 1, d, hour, Number(min), Number(s));
  // Le 31 février ou un mois inconnu glisseraient sur une autre date.
  if (new Date(Date.UTC(y, m - 1, d)).getUTCDate() !== d || m < 1 || m > 12) return null;
  if (suffix === "z") return new Date(wall);
  const zone = suffix.match(/^([+-])(\d{2}):?(\d{2})$/);
  if (zone) {
    const minutes = Number(zone[2]) * 60 + Number(zone[3]);
    return new Date(wall - (zone[1] === "-" ? -1 : 1) * minutes * 60_000);
  }
  // Deux passes : la nuit du changement d'heure, l'avance n'est pas la même avant et après.
  return new Date(wall - offsetMs(wall - offsetMs(wall, timeZone), timeZone));
}

/** Un champ reçu, une mesure par ligne : texte, nombre ou liste. */
function linesOf(field: unknown): string[] {
  if (Array.isArray(field)) return field.flatMap(linesOf);
  if (typeof field !== "string" && typeof field !== "number") return [];
  return String(field)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Les mesures d'un champ, chacune avec sa date. Une ligne aberrante (une valise pesée) est laissée de
 * côté ; si aucune ne se lit, c'est le raccourci qui est mal réglé, et on le dit.
 */
export function readSamples(
  body: Record<string, unknown>,
  field: string,
  dateField: string,
  parse: (text: string) => number | null,
  timeZone: string,
): Sample[] {
  const values = linesOf(body[field]);
  const dates = linesOf(body[dateField]);
  if (values.length !== dates.length) {
    throw new BadShortcut(
      `${values.length} valeur(s) dans « ${field} » mais ${dates.length} dans « ${dateField} ».`,
    );
  }
  const samples = values.flatMap((text, i) => {
    const value = parse(text);
    const at = parseMoment(dates[i], timeZone);
    return value !== null && at ? [{ value, at, date: dayIn(at, timeZone) }] : [];
  });
  if (values.length > 0 && samples.length === 0) {
    throw new BadShortcut(
      `Mesure illisible : « ${values[0].slice(0, 40)} » du « ${dates[0].slice(0, 40)} ».`,
    );
  }
  return samples;
}

/** La dernière mesure de chaque jour. */
function latestByDay(samples: readonly Sample[]): Map<string, Sample> {
  const byDay = new Map<string, Sample>();
  for (const sample of samples) {
    const known = byDay.get(sample.date);
    if (!known || sample.at > known.at) byDay.set(sample.date, sample);
  }
  return byDay;
}

/**
 * Ce qu'il faut ajouter : la dernière mesure de chaque jour, si elle est plus récente que la dernière
 * déjà traitée et que tout poids déjà enregistré ce jour-là. Celui d'un document ne compte pas : la
 * balance passe devant un scan, même arrivé le premier. `newest` devient la nouvelle limite : une mesure
 * corrigée ou supprimée dans l'app ne revient pas.
 */
export function weighInsToAdd(input: {
  weights: readonly Sample[];
  fats: readonly Sample[];
  /** Les poids déjà enregistrés, avec leur heure de saisie, et le document dont ils viennent. */
  known: ReadonlyArray<{ date: string; created_at: string; source_document_id: string | null }>;
  lastSampleAt: Date | null;
  now: Date;
}): { rows: WeighIn[]; newest: Date | null } {
  const oldest = input.now.getTime() - MAX_AGE_DAYS * 86_400_000;
  // La base refuse la date de demain et compte en UTC : juste après minuit, l'envoi suivant s'en charge.
  const lastDay = input.now.toISOString().slice(0, 10);
  const fresh = input.weights.filter(
    ({ at, date }) =>
      at.getTime() >= oldest &&
      date <= lastDay &&
      (input.lastSampleAt === null || at > input.lastSampleAt),
  );
  if (fresh.length === 0) return { rows: [], newest: null };

  const fats = latestByDay(input.fats);
  const noted = input.known.filter((row) => row.source_document_id === null);
  const rows = [...latestByDay(fresh).values()]
    .filter((s) => !noted.some((row) => row.date === s.date && new Date(row.created_at) >= s.at))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => {
      const fat = fats.get(s.date);
      return { date: s.date, weight: s.value, ...(fat && { body_fat: fat.value }) };
    });
  return { rows, newest: new Date(Math.max(...fresh.map((s) => s.at.getTime()))) };
}

/** Ce que l'iPhone et l'app affichent après un envoi. */
export function summary(rows: readonly WeighIn[]): string {
  const last = rows.at(-1);
  if (!last) return "Rien de nouveau : tes pesées sont déjà dans Icortex.";
  const day = new Date(`${last.date}T12:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
  });
  const latest = `${last.weight.toLocaleString("fr-FR")} kg le ${day}`;
  return rows.length === 1
    ? `Pesée ajoutée : ${latest}.`
    : `${rows.length} pesées ajoutées, la dernière : ${latest}.`;
}
