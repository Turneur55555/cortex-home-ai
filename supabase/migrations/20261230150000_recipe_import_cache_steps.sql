-- Le cache partagé des imports de recettes ne servait plus depuis le 29/08/2026 : le code y lit et y écrit
-- `language_rule_version`, une colonne jamais créée (son script était resté dans supabase/scripts). Chaque lecture
-- et chaque écriture échouaient en silence, et un lien déjà analysé repassait par l'IA.
--
-- `language_rule_version` : la version de la règle de langue (recipe-language.ts) qui a produit la fiche. 0 = d'avant
-- la garantie de francisation : jamais relue, remplacée au prochain import du même lien.
-- `instructions` : les étapes, une par ligne, comme dans `recipes`.
ALTER TABLE public.recipe_import_cache
  ADD COLUMN IF NOT EXISTS language_rule_version smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS instructions text;

NOTIFY pgrst, 'reload schema';
