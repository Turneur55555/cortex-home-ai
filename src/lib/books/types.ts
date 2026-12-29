/** Types du domaine « Mes sagas ». Logique pure : zéro React, zéro Supabase. */

export const BOOK_STATUSES = ["reading", "read", "to_read"] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

/** Ordre de saisie : du désir à la fin. */
export const BOOK_STATUS_EDIT_ORDER: readonly BookStatus[] = ["to_read", "reading", "read"];

/** Ce qu'une saga peut être (29/12/2026). La table s'appelle toujours `books`. */
export const SAGA_KINDS = ["book", "show", "movie", "game"] as const;
export type SagaKind = (typeof SAGA_KINDS)[number];

/** Une ligne = une étape : un tome, une saison, un film, un jeu. */
export type Book = {
  id: string;
  user_id: string;
  kind: SagaKind;
  title: string;
  author: string | null;
  isbn: string | null;
  status: BookStatus;
  rating: number | null;
  started_on: string | null;
  finished_on: string | null;
  genre: string | null;
  /** La longueur, dans l'unité de la catégorie : pages, épisodes, minutes. */
  pages: number | null;
  review: string | null;
  cover_url: string | null;
  cover_path: string | null;
  external_id: string | null;
  series: string | null;
  volume: number | null;
  /** La saga dans la source en ligne (`tvmaze:15299`, `wd:Q642878`), pour en retrouver la suite. */
  saga_ref: string | null;
  description: string | null;
  published_year: number | null;
  created_at: string;
  updated_at: string;
};

/** Champs saisissables (le reste est géré par le repository offline). */
export type BookInput = {
  kind: SagaKind;
  title: string;
  author?: string | null;
  isbn?: string | null;
  status: BookStatus;
  rating?: number | null;
  started_on?: string | null;
  finished_on?: string | null;
  genre?: string | null;
  pages?: number | null;
  review?: string | null;
  cover_url?: string | null;
  cover_path?: string | null;
  external_id?: string | null;
  series?: string | null;
  volume?: number | null;
  saga_ref?: string | null;
  description?: string | null;
  published_year?: number | null;
};

/** Une étape vue en ligne, pas forcément dans la liste du joueur. */
export type SagaStep = {
  externalId: string;
  title: string;
  /** Sa place dans la saga ; `null` pour une œuvre seule. */
  volume: number | null;
  author: string | null;
  /** « 2025 » ou « 2025-04-18 », selon ce que la source sait. */
  released: string | null;
  length: number | null;
  isbn: string | null;
  coverUrl: string | null;
};

/** Un résultat de recherche : une saga (ou une œuvre seule), avec les étapes déjà connues. */
export type SagaHit = {
  kind: SagaKind;
  ref: string | null;
  title: string;
  author: string | null;
  coverUrl: string | null;
  isSaga: boolean;
  steps: SagaStep[];
};

export type BookSuggestion = {
  title: string;
  author: string;
  why: string;
};
