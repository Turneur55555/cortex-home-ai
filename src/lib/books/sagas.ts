/**
 * LES SAGAS, EN PUR : ce que le joueur a noté, croisé avec ce que la source en ligne connaît.
 *
 * Logique PURE (zéro React, zéro réseau). Une ligne de `books` est une étape ; une étape encore
 * jamais notée n'existe que dans la source et se dessine en gris sur le chemin.
 */

import { KIND_WORDS, describeLength, formatNumber } from "./kinds";
import { norm, sagaKey } from "./series";
import type { Book, BookInput, BookStatus, SagaKind, SagaStep } from "./types";

export interface Saga<T extends Book = Book> {
  /** `book-primal-hunter` : stable, et lisible dans l'adresse. */
  key: string;
  kind: SagaKind;
  title: string;
  ref: string | null;
  author: string | null;
  rows: T[];
}

export const sagaId = (kind: SagaKind, title: string): string =>
  `${kind}-${sagaKey(title).replace(/ /g, "-")}`;

/** Les sagas, la dernière touchée d'abord, et ce qui n'appartient à aucune. */
export function groupSagas<T extends Book>(rows: readonly T[]): { sagas: Saga<T>[]; alone: T[] } {
  const byKey = new Map<string, Saga<T>>();
  const alone: T[] = [];
  const recent = [...rows].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  for (const row of recent) {
    const title = row.series?.trim();
    if (!title) {
      alone.push(row);
      continue;
    }
    const key = sagaId(row.kind, title);
    const saga = byKey.get(key) ?? {
      key,
      kind: row.kind,
      title,
      ref: null,
      author: null,
      rows: [],
    };
    saga.ref ??= row.saga_ref;
    saga.author ??= row.author;
    saga.rows.push(row);
    byKey.set(key, saga);
  }
  return { sagas: [...byKey.values()], alone };
}

export interface PathStep<T extends Book = Book> {
  key: string;
  /** Sa place, affichée dans le rond. */
  number: number;
  name: string;
  row: T | null;
  step: SagaStep | null;
  length: number | null;
  released: string | null;
  coverUrl: string | null;
  state: "done" | "current" | "next" | "later" | "upcoming";
}

/** L'année qu'une source donne à une suite annoncée sans date (`sources/tvmaze.ts`). */
const NO_DATE = "9999";

/** Un numéro au-delà vient d'une erreur de lecture, pas d'une vraie saga. */
const MAX_STEPS = 400;

const isUpcoming = (released: string | null, today: string) =>
  released !== null && released > today.slice(0, released.length);

/** « Le Seigneur des anneaux : Les Deux Tours » : sur le chemin de la saga, la fin suffit. */
function shortTitle(title: string, saga: string): string {
  const [prefix, ...end] = title.split(/\s*(?::|\s[–-])\s+/);
  return end.length > 0 && sagaKey(prefix) === sagaKey(saga) ? end.join(" : ") : title;
}

/** Ce titre ne fait-il que répéter la saga et le numéro (« Primal hunter. Tome 2 ») ? */
function isOnlyNumber(title: string, saga: string): boolean {
  // Un titre resté en japonais ne dit rien de plus que le numéro.
  if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(title)) return true;
  const rest = norm(title)
    .replace(/^the /, "")
    .replace(sagaKey(saga), "")
    .replace(/\b(?:tome|t|vol|volume|book|livre)\b/g, "");
  return !/[a-z]/.test(rest);
}

export function stepName(
  kind: SagaKind,
  { title, volume, series }: Pick<Book, "title" | "volume" | "series">,
): string {
  const { step } = KIND_WORDS[kind];
  const numbered =
    volume === null ? title : `${step[0].toUpperCase()}${step.slice(1)} ${formatNumber(volume)}`;
  if (kind === "show" || !title) return numbered;
  if (!series) return title;
  return kind === "book" && isOnlyNumber(title, series) ? numbered : shortTitle(title, series);
}

/** Les étapes d'une saga, dans l'ordre : les siennes, celles de la source, et les tomes entre deux. */
export function sagaPath<T extends Book>(
  saga: Saga<T>,
  online: readonly SagaStep[],
  today: string,
): PathStep<T>[] {
  const slots = new Map<string, { volume: number | null; row: T | null; step: SagaStep | null }>();
  const slotOf = (volume: number | null, title: string) =>
    volume === null ? `titre:${norm(title)}` : `n:${volume}`;
  for (const step of online) {
    if (step.volume !== null && step.volume > MAX_STEPS) continue;
    const key = slotOf(step.volume, step.title);
    if (!slots.has(key)) slots.set(key, { volume: step.volume, row: null, step });
  }
  for (const row of saga.rows) {
    const known = [...slots.entries()].find(
      ([, { step }]) => step !== null && step.externalId === row.external_id,
    );
    const key = known?.[0] ?? slotOf(row.volume, row.title);
    const slot = slots.get(key) ?? { volume: row.volume, row: null, step: null };
    slots.set(key, { ...slot, row: slot.row ?? row });
  }
  // Un tome 50 suppose les 49 autres, même quand la source en a oublié.
  if (saga.kind === "book") {
    const whole = [...slots.values()].flatMap(({ volume }) =>
      volume !== null && Number.isInteger(volume) ? [volume] : [],
    );
    for (let volume = 1; volume < Math.max(0, ...whole); volume += 1) {
      const key = `n:${volume}`;
      if (!slots.has(key)) slots.set(key, { volume, row: null, step: null });
    }
  }

  const ordered = [...slots.entries()].sort(
    ([, a], [, b]) =>
      (a.volume ?? Infinity) - (b.volume ?? Infinity) ||
      (a.step?.released ?? "9").localeCompare(b.step?.released ?? "9"),
  );
  const reading = ordered.findIndex(([, { row }]) => row?.status === "reading");
  const nextIndex =
    reading >= 0
      ? reading
      : ordered.findIndex(
          ([, { row, step }]) =>
            row?.status !== "read" && !isUpcoming(step?.released ?? null, today),
        );

  return ordered.map(([key, { volume, row, step }], index) => {
    const released = step?.released ?? (row?.published_year ? String(row.published_year) : null);
    const title = row?.title ?? step?.title ?? "";
    return {
      key,
      number: volume ?? index + 1,
      name: stepName(saga.kind, { title, volume: volume ?? index + 1, series: saga.title }),
      row,
      step,
      length: row?.pages ?? step?.length ?? null,
      released,
      coverUrl: row?.cover_url ?? step?.coverUrl ?? null,
      state:
        row?.status === "read"
          ? "done"
          : row?.status === "reading"
            ? "current"
            : isUpcoming(released, today)
              ? "upcoming"
              : index === nextIndex
                ? "next"
                : "later",
    };
  });
}

/** « 2025 », « prévue en 2028 », « annoncée ». */
export function describeRelease(released: string, isUpcoming: boolean): string {
  const year = released.slice(0, 4);
  if (!isUpcoming) return year;
  return released === NO_DATE ? "annoncée" : `prévue en ${year}`;
}

/** « 1 tome lu, 5 t'attendent : 3 421 pages. » */
export function describePath(kind: SagaKind, path: readonly PathStep[]): string {
  const words = KIND_WORDS[kind];
  const done = path.filter(({ state }) => state === "done").length;
  const waiting = path.filter(({ state }) => state !== "done" && state !== "upcoming");
  const upcoming = path.find(({ state }) => state === "upcoming");
  const plural = (n: number) => (n > 1 ? words.steps : words.step);
  const said =
    done === 0
      ? `${waiting.length} ${plural(waiting.length)} t'${waiting.length > 1 ? "attendent" : "attend"}`
      : `${done} ${plural(done)} ${done > 1 ? words.done.many : words.done.one}${
          waiting.length > 0
            ? `, ${waiting.length} t'${waiting.length > 1 ? "attendent" : "attend"}`
            : ""
        }`;
  // Un total ne se dit que s'il est complet.
  const lengths = waiting.map(({ length }) => length);
  const total = lengths.every((length) => length !== null)
    ? lengths.reduce<number>((sum, length) => sum + (length ?? 0), 0)
    : null;
  const effort = waiting.length > 0 ? describeLength(kind, total) : null;
  const next =
    waiting.length === 0 && upcoming?.released
      ? ` La suite est ${describeRelease(upcoming.released, true)}.`
      : "";
  return `${said}${effort ? ` : ${effort}` : ""}.${next}`;
}

/** La ligne à écrire pour une étape qui n'est encore que dans la source. */
export function rowOfStep(
  saga: Pick<Saga, "kind" | "title" | "ref" | "author">,
  { number, name, step, length, released, coverUrl }: Omit<PathStep, "row" | "key" | "state">,
  status: BookStatus,
): BookInput {
  return {
    kind: saga.kind,
    title: step?.title || name,
    author: step?.author ?? saga.author,
    isbn: step?.isbn,
    status,
    pages: length,
    cover_url: coverUrl,
    external_id: step?.externalId,
    series: saga.title,
    volume: number,
    saga_ref: saga.ref,
    published_year: released && released !== NO_DATE ? Number(released.slice(0, 4)) : null,
  };
}

/** Changer où l'on en est. `today` absent : fini un jour dont on ne sait plus la date. */
export function statusPatch(
  row: Pick<Book, "rating" | "started_on" | "finished_on"> | null,
  status: BookStatus,
  today?: string,
): Pick<Book, "status" | "rating" | "started_on" | "finished_on"> {
  const started = row?.started_on ?? null;
  return {
    status,
    rating: status === "read" ? (row?.rating ?? null) : null,
    started_on:
      status === "to_read" ? null : status === "reading" ? (started ?? today ?? null) : started,
    finished_on: status === "read" ? (row?.finished_on ?? today ?? null) : null,
  };
}
