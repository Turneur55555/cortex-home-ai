-- Enregistrer un repas hors ligne (demande de Nathan, 29/12/2026) : les aliments vivent dans la ligne du
-- repas. Le moteur hors ligne rejoue une ligne à la fois ; un repas et ses aliments partent donc ensemble,
-- ou pas du tout.
--
-- `saved_meals.items` devient la source. `saved_meal_items` reste, recopiée par trigger, pour l'export,
-- `log_saved_meal` et les versions de l'app encore en cache.
ALTER TABLE public.saved_meals ADD COLUMN IF NOT EXISTS items jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.saved_meals.items IS
  'Aliments du repas, dans l''ordre. Source de vérité ; saved_meal_items en est la copie, tenue par trigger.';

UPDATE public.saved_meals m
SET items = i.items
FROM (
  SELECT saved_meal_id,
         jsonb_agg(to_jsonb(s) - 'id' - 'saved_meal_id' - 'sort_order' - 'created_at'
                   ORDER BY sort_order, created_at) AS items
  FROM public.saved_meal_items s
  GROUP BY saved_meal_id
) i
WHERE i.saved_meal_id = m.id AND m.items = '[]'::jsonb;

CREATE OR REPLACE FUNCTION public.copy_saved_meal_items() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $function$
BEGIN
  DELETE FROM public.saved_meal_items WHERE saved_meal_id = NEW.id;
  INSERT INTO public.saved_meal_items(
    saved_meal_id, food_id, name, calories, proteins, carbs, fats,
    base_calories, base_proteins, base_carbs, base_fats,
    serving_count, consumed_quantity, consumed_unit, consumed_grams_per_unit, sort_order)
  SELECT
    NEW.id,
    -- Un aliment retiré du catalogue entre-temps ne doit pas bloquer la synchronisation du repas.
    (SELECT f.id FROM public.foods f WHERE f.id = i.food_id),
    coalesce(i.name, ''), round(i.calories)::integer, i.proteins, i.carbs, i.fats,
    i.base_calories, i.base_proteins, i.base_carbs, i.base_fats,
    coalesce(i.serving_count, 1), i.consumed_quantity, i.consumed_unit, i.consumed_grams_per_unit,
    (e.position - 1)::smallint
  FROM jsonb_array_elements(
         CASE WHEN jsonb_typeof(NEW.items) = 'array' THEN NEW.items ELSE '[]'::jsonb END
       ) WITH ORDINALITY AS e(item, position)
  CROSS JOIN LATERAL jsonb_to_record(e.item) AS i(
    food_id uuid, name text, calories numeric, proteins double precision, carbs double precision,
    fats double precision, base_calories double precision, base_proteins double precision,
    base_carbs double precision, base_fats double precision, serving_count double precision,
    consumed_quantity double precision, consumed_unit text, consumed_grams_per_unit double precision);
  RETURN NULL;
END $function$;

-- Après la reprise ci-dessus : la copie existante n'a pas à être réécrite.
DROP TRIGGER IF EXISTS trg_saved_meals_copy_items ON public.saved_meals;
CREATE TRIGGER trg_saved_meals_copy_items AFTER INSERT OR UPDATE OF items ON public.saved_meals
FOR EACH ROW EXECUTE FUNCTION public.copy_saved_meal_items();

-- Les versions de l'app encore en cache appellent ces fonctions : elles écrivent désormais la source.
CREATE OR REPLACE FUNCTION public.create_saved_meal(
  p_name text, p_meal text DEFAULT NULL::text, p_items jsonb DEFAULT '[]'::jsonb
) RETURNS uuid
LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF coalesce(btrim(p_name), '') = '' THEN RAISE EXCEPTION 'name_required'; END IF;
  INSERT INTO public.saved_meals(user_id, name, meal, items)
    VALUES (auth.uid(), p_name, p_meal, coalesce(p_items, '[]'::jsonb))
    RETURNING id INTO v_id;
  RETURN v_id;
END $function$;

CREATE OR REPLACE FUNCTION public.update_saved_meal(
  p_id uuid, p_name text, p_meal text DEFAULT NULL::text, p_items jsonb DEFAULT '[]'::jsonb
) RETURNS void
LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF coalesce(btrim(p_name), '') = '' THEN RAISE EXCEPTION 'name_required'; END IF;
  UPDATE public.saved_meals
    SET name = p_name, meal = p_meal, items = coalesce(p_items, '[]'::jsonb)
    WHERE id = p_id AND user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.duplicate_saved_meal(p_id uuid) RETURNS uuid
LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE
  v_new_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  INSERT INTO public.saved_meals(user_id, name, meal, items)
    SELECT auth.uid(), name || ' (copie)', meal, items
    FROM public.saved_meals WHERE id = p_id AND user_id = auth.uid()
    RETURNING id INTO v_new_id;
  IF v_new_id IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  RETURN v_new_id;
END $function$;

NOTIFY pgrst, 'reload schema';
