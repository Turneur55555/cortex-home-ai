import { annotateSeries, norm, sagaKey } from "./series";
import type { SagaHit, SagaStep } from "./types";

/** Deux fiches du même tome n'en font qu'une : chaque source apporte ce que l'autre ignore. */
function combine(a: SagaStep, b: SagaStep): SagaStep {
  return {
    externalId: a.externalId,
    title: a.title || b.title,
    volume: a.volume ?? b.volume,
    author: a.author ?? b.author,
    released:
      a.released && b.released
        ? a.released < b.released
          ? a.released
          : b.released
        : (a.released ?? b.released),
    length: a.length ?? b.length,
    isbn: a.isbn ?? b.isbn,
    coverUrl: a.coverUrl ?? b.coverUrl,
  };
}

/** Les tomes d'une même saga, vus par plusieurs sources ; la première gagne, les autres complètent. */
export function mergeSteps(...sources: readonly (readonly SagaStep[])[]): SagaStep[] {
  const byVolume = new Map<number, SagaStep>();
  for (const step of sources.flat()) {
    if (step.volume === null) continue;
    const known = byVolume.get(step.volume);
    byVolume.set(step.volume, known ? combine(known, step) : step);
  }
  return [...byVolume.values()].sort((a, b) => a.volume! - b.volume!);
}

/** « Primal Hunter » plutôt que « Primal hunter ». */
const capitals = (title: string) => title.replace(/[^\p{Lu}]/gu, "").length;

const MAX_HITS = 24;

/**
 * Regroupe les livres trouvés en sagas : celles que la source nomme, et celles que les titres
 * trahissent (« Primal hunter. Tome 2 »). `sources` va de la plus fiable à la moins fiable.
 */
export function groupBookResults(
  query: string,
  series: readonly { ref: string; title: string; coverUrl: string | null }[],
  sources: readonly (readonly SagaStep[])[],
): SagaHit[] {
  const annotated = annotateSeries(
    sources.flat().map((step) => ({ ...step, series: null as string | null })),
  );
  const hits = new Map<string, SagaHit>();
  for (const { ref, title, coverUrl } of series) {
    const key = sagaKey(title);
    if (!hits.has(key)) {
      hits.set(key, { kind: "book", ref, title, author: null, coverUrl, isSaga: true, steps: [] });
    }
  }
  const alone: SagaStep[] = [];
  for (const { series: saga, ...step } of annotated) {
    if (!saga || step.volume === null) {
      alone.push(step);
      continue;
    }
    const key = sagaKey(saga);
    const hit = hits.get(key) ?? {
      kind: "book" as const,
      ref: null,
      title: saga,
      author: null,
      coverUrl: null,
      isSaga: true,
      steps: [],
    };
    if (!hit.ref && norm(saga) === norm(hit.title) && capitals(saga) > capitals(hit.title)) {
      hit.title = saga;
    }
    hit.steps = mergeSteps(hit.steps, [step]);
    hit.author ??= step.author;
    hits.set(key, hit);
  }
  for (const hit of hits.values()) hit.coverUrl = hit.steps[0]?.coverUrl ?? hit.coverUrl;

  // Une œuvre seule ; le titre nu d'une saga déjà trouvée n'en est pas une.
  const works = new Map<string, SagaStep>();
  for (const step of alone) {
    const key = norm(step.title);
    if (hits.has(sagaKey(step.title))) continue;
    const known = works.get(key);
    works.set(key, known ? combine(known, step) : step);
  }
  const all: SagaHit[] = [
    ...hits.values(),
    ...[...works.values()].map((step) => ({
      kind: "book" as const,
      ref: null,
      title: step.title,
      author: step.author,
      coverUrl: step.coverUrl,
      isSaga: false,
      steps: [step],
    })),
  ];
  const wanted = sagaKey(query);
  const rank = ({ title }: SagaHit) => {
    const key = sagaKey(title);
    if (key === wanted) return 0;
    return wanted.split(" ").every((word) => key.includes(word)) ? 1 : 2;
  };
  const ranked = all.sort((a, b) => rank(a) - rank(b));
  // Ce qui ne porte pas tous les mots ne s'affiche que faute de mieux.
  const close = ranked.filter((hit) => rank(hit) < 2);
  return (close.length > 0 ? close : ranked).slice(0, MAX_HITS);
}

/** Autant de tomes manquants d'affilée : la suite vient d'une autre édition. */
const HOLE = 4;

/**
 * Les tomes d'UNE saga dans des résultats de recherche. Après un grand trou, on s'arrête : « The Primal
 * Hunter 17 », en anglais, ne prolonge pas les six tomes parus en français.
 */
export function stepsOfSaga(title: string, sources: readonly (readonly SagaStep[])[]): SagaStep[] {
  const key = sagaKey(title);
  const steps = annotateSeries(
    sources.flat().map((step) => ({ ...step, series: null as string | null })),
  )
    .filter(({ series }) => series !== null && sagaKey(series) === key)
    .map(({ series: _series, ...step }) => step);
  const merged = mergeSteps(steps);
  const end = merged.findIndex(
    ({ volume }, index) => index > 0 && volume! - merged[index - 1].volume! > HOLE,
  );
  return end < 0 ? merged : merged.slice(0, end);
}
