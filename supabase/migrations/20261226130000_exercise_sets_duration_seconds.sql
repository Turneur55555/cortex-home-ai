-- =====================================================================
-- Séances — une série peut se faire au temps (26/12/2026).
--
-- Constat : Farmer's Carry d'une minute enregistré « 10 reps », chaise de 45 secondes enregistrée
-- « 1 rep ». `exercise_sets` ne savait compter que des répétitions.
--
--   exercise_sets.duration_seconds                      : secondes tenues ; NULL = en répétitions ;
--   workout_template_exercises.default_duration_seconds : le même réglage dans un modèle.
--
-- Une série au temps est UNE répétition tenue N secondes : `reps` y vaut 1
-- (src/lib/fitness/timedSets.ts). Le trigger d'XP, qui lit reps et weight, n'a rien à savoir de plus.
--
-- Ni CHECK ni valeur par défaut, et c'est voulu : tables offline, une violation de contrainte
-- retiendrait la séance (INVARIANTS §1.7). La borne (une heure) est tenue à la saisie, §2.4.
--
-- Additive, facultative, idempotente : sans effet sur les lignes existantes.
-- =====================================================================

ALTER TABLE public.exercise_sets
  ADD COLUMN IF NOT EXISTS duration_seconds smallint;
ALTER TABLE public.workout_template_exercises
  ADD COLUMN IF NOT EXISTS default_duration_seconds smallint;

COMMENT ON COLUMN public.exercise_sets.duration_seconds IS
  'Série au temps : secondes tenues, avec reps = 1. NULL = série en répétitions.';
COMMENT ON COLUMN public.workout_template_exercises.default_duration_seconds IS
  'Exercice au temps : secondes par série. NULL = en répétitions (default_reps).';
