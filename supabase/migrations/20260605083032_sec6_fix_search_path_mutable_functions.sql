
-- SEC-6: Fixer le search_path sur les fonctions exposées
ALTER FUNCTION public.update_updated_at() SET search_path = public;
ALTER FUNCTION public.cleanup_expired_cache() SET search_path = public;
ALTER FUNCTION public.touch_health_data_imports_updated_at() SET search_path = public;
ALTER FUNCTION public.set_updated_at() SET search_path = public;
