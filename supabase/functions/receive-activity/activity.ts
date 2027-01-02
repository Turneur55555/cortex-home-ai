// Le pouls au repos, les pas et la variabilité du pouls, envoyés par l'app Raccourcis de l'iPhone.
//
// Chaque envoi porte les 3 derniers jours : iOS ferme Santé quand l'iPhone est verrouillé, un envoi manqué
// doit se rattraper au suivant. Aucun réseau ici, tout est testé.
import { BadShortcut, linesOf, parseDay } from "../_shared/shortcut.ts";

/** Les bornes de `daily_activity`, et ce que l'iPhone écrit après le nombre. */
const FIELDS = [
  { field: "pas", column: "steps", max: 200_000, unit: /^(pas|steps?|count)?$/ },
  {
    field: "pouls",
    column: "resting_hr",
    max: 250,
    unit: /^(bpm|count\/min|batt?(\.|ements)?( ?(\/|par) ?min(ute)?\.?)?)?$/,
  },
  { field: "variabilite", column: "hrv_ms", max: 300, unit: /^(ms)?$/ },
] as const;
type Field = (typeof FIELDS)[number];
type Column = Field["column"];

/** Plus vieux, un relevé relève de l'import complet d'Apple Santé. */
const MAX_AGE_DAYS = 10;
const DAY_MS = 86_400_000;
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export type ActivityDay = { date: string } & Record<Column, number | null>;

/** « 8 432 pas », « 57.5 bpm » → un entier. Autre unité ou hors bornes : `null`. */
export function parseCount(
  text: string,
  { max, unit }: Pick<Field, "max" | "unit">,
): number | null {
  const found = text.toLowerCase().match(/^(\d{1,3}(?:\s\d{3})+|\d+)(?:[.,](\d+))?\s*(.*)$/);
  if (!found || !unit.test(found[3])) return null;
  const value = Math.round(Number(`${found[1].replace(/\s/g, "")}.${found[2] ?? 0}`));
  return value <= max ? value : null;
}

/** Les relevés d'un champ, par jour. Un champ mal réglé lève un `BadShortcut` qui dit quoi corriger. */
function readField(body: Record<string, unknown>, rule: Field): Map<string, number> {
  const { field } = rule;
  const values = linesOf(body[field]);
  const dates = linesOf(body[`date_${field}`]);
  if (values.length !== dates.length) {
    throw new BadShortcut(
      `${values.length} valeur(s) dans « ${field} » mais ${dates.length} dans « date_${field} ».`,
    );
  }
  const byDay = new Map<string, number[]>();
  for (const [i, text] of values.entries()) {
    const value = parseCount(text, rule);
    const date = parseDay(dates[i]);
    if (value === null || !date) {
      throw new BadShortcut(
        `« ${field} » illisible : « ${text.slice(0, 30)} » du « ${dates[i].slice(0, 30)} ».`,
      );
    }
    // Zéro veut dire « pas mesuré ».
    if (value > 0) byDay.set(date, [...(byDay.get(date) ?? []), value]);
  }
  // Additionner les relevés bruts compterait deux fois les pas vus par l'iPhone et par la montre.
  if (field === "pas" && [...byDay.values()].some((found) => found.length > 1)) {
    throw new BadShortcut(
      "« pas » : plusieurs relevés le même jour. Choisis « Grouper par : Jour ».",
    );
  }
  return new Map(
    [...byDay].map(([date, found]) => [
      date,
      Math.round(found.reduce((sum, value) => sum + value, 0) / found.length),
    ]),
  );
}

/** Ce que dit l'envoi. Un champ mal réglé n'empêche pas les autres d'entrer. */
export function readActivity(
  body: Record<string, unknown>,
  now: Date,
): { days: ActivityDay[]; problems: string[] } {
  const problems: string[] = [];
  const days = new Map<string, ActivityDay>();
  const oldest = ymd(now.getTime() - MAX_AGE_DAYS * DAY_MS);
  // Juste après minuit en France, le serveur compte encore la veille.
  const newest = ymd(now.getTime() + DAY_MS / 2);
  for (const rule of FIELDS) {
    try {
      for (const [date, value] of readField(body, rule)) {
        if (date < oldest || date > newest) continue;
        const day = days.get(date) ?? { date, steps: null, resting_hr: null, hrv_ms: null };
        day[rule.column] = value;
        days.set(date, day);
      }
    } catch (e) {
      if (!(e instanceof BadShortcut)) throw e;
      problems.push(e.message);
    }
  }
  return { days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)), problems };
}

/**
 * Les lignes à écrire, complètes : ce que l'envoi n'a pas reste tel quel.
 * Le total de pas d'un jour ne redescend jamais. Le jour le plus ancien de l'envoi peut être coupé en
 * deux : avant hier, une moyenne déjà connue ne change plus.
 */
export function mergeActivity(
  sent: readonly ActivityDay[],
  known: readonly ActivityDay[],
  now: Date,
): ActivityDay[] {
  const yesterday = ymd(now.getTime() - DAY_MS);
  return sent.flatMap((day) => {
    const old = known.find(({ date }) => date === day.date);
    if (!old) return [day];
    const average = (column: "resting_hr" | "hrv_ms") =>
      day.date < yesterday ? (old[column] ?? day[column]) : (day[column] ?? old[column]);
    const merged: ActivityDay = {
      date: day.date,
      steps:
        day.steps === null && old.steps === null ? null : Math.max(day.steps ?? 0, old.steps ?? 0),
      resting_hr: average("resting_hr"),
      hrv_ms: average("hrv_ms"),
    };
    return FIELDS.some(({ column }) => merged[column] !== old[column]) ? [merged] : [];
  });
}

/** Ce que l'app affiche après un envoi : le dernier jour reçu, puis ce qui reste à corriger. */
export function summary(days: readonly ActivityDay[], problems: readonly string[]): string {
  const last = days.at(-1);
  if (!last) {
    return problems.length > 0
      ? problems.join(" ")
      : "Rien reçu : Santé n'a aucune mesure sur 3 jours, ou l'iPhone était verrouillé.";
  }
  const day = new Date(`${last.date}T12:00:00Z`)
    .toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" })
    .replace(/^1 /, "1er ");
  const figures = [
    last.steps !== null && `${last.steps.toLocaleString("fr-FR")} pas`,
    last.resting_hr !== null && `pouls ${last.resting_hr}`,
    last.hrv_ms !== null && `variabilité ${last.hrv_ms} ms`,
  ].filter(Boolean);
  return [`Le ${day} : ${figures.join(", ")}.`, ...problems].join(" ");
}
