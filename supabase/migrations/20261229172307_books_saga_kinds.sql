-- « Mes sagas » (demande de Nathan, 29/12/2026) : la bibliothèque accueille aussi les séries, les films
-- et les jeux. Une ligne reste une étape : un tome, une saison, un film, un jeu.
-- `pages` garde son nom et porte la longueur dans l'unité de la catégorie (pages, épisodes, minutes).
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'book';
ALTER TABLE public.books DROP CONSTRAINT IF EXISTS books_kind_check;
ALTER TABLE public.books ADD CONSTRAINT books_kind_check
  CHECK (kind IN ('book', 'show', 'movie', 'game'));

-- La saga dans la source en ligne (`tvmaze:15299`, `wd:Q642878`), pour en retrouver la suite.
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS saga_ref text;
ALTER TABLE public.books DROP CONSTRAINT IF EXISTS books_saga_ref_length;
ALTER TABLE public.books ADD CONSTRAINT books_saga_ref_length
  CHECK (saga_ref IS NULL OR char_length(saga_ref) <= 100);
