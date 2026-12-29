-- Le Dressing est supprimé à la demande de Nathan (29/12/2026). Son code, ses photos, son bucket et sa
-- fonction serveur sont déjà partis : restent ses cinq tables, les règles d'accès à ses photos et la
-- trace de ses appels à l'IA. Sans CASCADE : si autre chose en dépendait, la migration s'arrêterait.
DROP TABLE IF EXISTS public.outfit_feedback;
DROP TABLE IF EXISTS public.outfit_items;
DROP TABLE IF EXISTS public.outfits;
DROP TABLE IF EXISTS public.wardrobe_items;
DROP TABLE IF EXISTS public.wardrobe_preferences;

DROP POLICY IF EXISTS "wardrobe_storage_select_own" ON storage.objects;
DROP POLICY IF EXISTS "wardrobe_storage_insert_own" ON storage.objects;
DROP POLICY IF EXISTS "wardrobe_storage_update_own" ON storage.objects;
DROP POLICY IF EXISTS "wardrobe_storage_delete_own" ON storage.objects;

DELETE FROM public.rate_limits WHERE action = 'analyze_wardrobe_item';

ALTER TABLE public.rate_limits DROP CONSTRAINT IF EXISTS rate_limits_action_check;
ALTER TABLE public.rate_limits ADD CONSTRAINT rate_limits_action_check CHECK (
  action IN (
    'analyze_pdf', 'scan_fridge', 'scan_meal', 'coach_workout',
    'recipe_assistant', 'muscle_readiness', 'chat', 'scan_image',
    'parse_meal_text', 'scan_exercise', 'analyze_exercise_muscles',
    'analyze_workout', 'analyze_image', 'food_lookup',
    'analyze_exercise', 'verify_exercise_rank',
    'nutrition_health_insight', 'estimate_body_fat_photo',
    'recipe_import', 'recipe_variants', 'book_recommendations'
  )
);
