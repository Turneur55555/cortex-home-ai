-- =====================================================================
-- Montées de grade : remettre l'enregistrement automatique (26/12/2026).
--
-- `compute_tier_index_from_xp`, `record_rank_promotions` et leur trigger
-- (20260725130000) avaient disparu de la base après le 06/08/2026 : le
-- journal s'arrêtait à Sublime alors que le joueur est Éternel. Aucune
-- migration du dépôt ne les retire : la suppression a eu lieu hors dépôt.
--
-- Ne touche ni à l'XP, ni au niveau, ni aux seuils. Rejouable sans effet.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.compute_tier_index_from_xp(_xp integer)
  RETURNS integer
  LANGUAGE sql
  IMMUTABLE
  SET search_path TO 'public'
AS $function$
  SELECT COALESCE(MAX(idx - 1), 0)::integer
  FROM unnest(ARRAY[
    0,200,550,900,1350,
    1800,2600,3700,5000,6450,
    8000,9700,12250,15200,18500,
    22000,25450,30500,36400,43000,
    50000,55550,63700,73200,83700,
    95000,116600,148200,185100,226000
  ]) WITH ORDINALITY AS t(threshold, idx)
  WHERE t.threshold <= GREATEST(_xp, 0);
$function$;

CREATE OR REPLACE FUNCTION public.record_rank_promotions()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $function$
DECLARE
  _new_tier integer := public.compute_tier_index_from_xp(NEW.xp);
BEGIN
  -- L'XP monte des dizaines de fois par séance : n'écrire que si le palier change.
  IF TG_OP = 'UPDATE' AND _new_tier <= public.compute_tier_index_from_xp(OLD.xp) THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.rank_promotions (user_id, tier_index, xp_at_promotion)
  SELECT NEW.user_id, i, NEW.xp
  FROM generate_series(0, _new_tier) AS i
  ON CONFLICT (user_id, tier_index) DO NOTHING;
  RETURN NEW;
END;
$function$;

-- Une fonction de trigger n'a pas à être appelable par l'API.
REVOKE ALL ON FUNCTION public.record_rank_promotions() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_record_rank_promotions ON public.user_stats;
CREATE TRIGGER trg_record_rank_promotions
  AFTER INSERT OR UPDATE OF xp ON public.user_stats
  FOR EACH ROW
  EXECUTE FUNCTION public.record_rank_promotions();

-- ── Rattrapage, à la VRAIE date ────────────────────────────────────────
-- Le journal d'XP dit quand chaque seuil a été franchi : on remonte le temps
-- depuis l'XP actuelle. Sans trace d'un palier, on n'invente pas de date.
WITH balance AS (
  SELECT
    e.user_id,
    e.created_at,
    s.xp - COALESCE(
      SUM(e.amount) OVER (
        PARTITION BY e.user_id
        ORDER BY e.created_at DESC, e.id DESC
        ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
      ),
      0
    ) AS xp_after,
    e.amount
  FROM public.xp_events e
  JOIN public.user_stats s ON s.user_id = e.user_id
),
crossed AS (
  SELECT DISTINCT ON (b.user_id, i)
    b.user_id, i AS tier_index, b.xp_after, b.created_at
  FROM balance b
  CROSS JOIN generate_series(0, 29) AS i
  WHERE public.compute_tier_index_from_xp(b.xp_after::integer) >= i
    AND public.compute_tier_index_from_xp((b.xp_after - b.amount)::integer) < i
  ORDER BY b.user_id, i, b.created_at
)
INSERT INTO public.rank_promotions (user_id, tier_index, xp_at_promotion, created_at)
SELECT user_id, tier_index, xp_after::integer, created_at
FROM crossed
ON CONFLICT (user_id, tier_index) DO NOTHING;
