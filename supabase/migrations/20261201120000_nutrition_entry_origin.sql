-- =====================================================================
-- Nutrition — l'origine de chaque aliment saisi (01/12/2026).
--
-- Constat : une ligne du journal ne dit ni d'où elle vient (photo IA,
-- dictée IA, bibliothèque, code-barres, repas habituel…) ni à quel aliment du
-- catalogue elle correspond. Impossible de mesurer la précision de l'IA, et
-- l'analyse des micronutriments doit retrouver l'aliment par son NOM.
--
--   entry_source : chemin de saisie (texte libre côté base, liste fermée côté
--                  client : src/lib/nutrition/entrySource.ts) ;
--   food_id      : aliment du catalogue `foods` quand il est connu.
--
-- ── Ni CHECK ni clé étrangère, et c'est voulu ──
-- `nutrition` est branchée sur le moteur offline (createOfflineRepository).
-- Une violation de contrainte à la synchronisation est classée définitive :
-- l'opération passerait `blocked` et retiendrait la journée (INVARIANTS §1.7,
-- même raisonnement que weekly_plan_days). Une origine inconnue ou un aliment
-- du catalogue disparu ne doivent JAMAIS bloquer une saisie : `food_id` est
-- une référence souple, vérifiée à la lecture.
--
-- Additive, nullable, idempotente : rejouable sans erreur, sans effet sur les
-- lignes existantes (origine inconnue = NULL).
-- =====================================================================

ALTER TABLE public.nutrition ADD COLUMN IF NOT EXISTS entry_source text;
ALTER TABLE public.nutrition ADD COLUMN IF NOT EXISTS food_id uuid;

CREATE INDEX IF NOT EXISTS nutrition_food_id_idx
  ON public.nutrition (food_id)
  WHERE food_id IS NOT NULL;

COMMENT ON COLUMN public.nutrition.entry_source IS
  'Chemin de saisie (ai_photo, ai_voice, library, barcode, habit, saved_meal, recipe, copy, manual) — liste côté client, sans CHECK (table offline).';
COMMENT ON COLUMN public.nutrition.food_id IS
  'Aliment du catalogue foods quand il est connu — référence souple, sans clé étrangère (table offline).';
