-- Inscription : le nouveau compte reçoit sa ligne dans `users_profiles`, la table que l'app lit et
-- écrit (pseudo, avatar). La table `profiles`, qu'aucun écran ne lisait, disparaît.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  INSERT INTO public.users_profiles (id) VALUES (NEW.id) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TABLE IF EXISTS public.profiles;
