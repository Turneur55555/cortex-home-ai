-- Pesées automatiques : l'adresse personnelle où l'iPhone envoie les mesures de la balance.
-- RENPHO écrit dans Santé, un raccourci iOS envoie à la fonction serveur `receive-weigh-in`.
--
-- La clé que porte l'adresse n'est jamais stockée, seulement son empreinte SHA-256. Une adresse par
-- compte : en créer une autre remplace la précédente.
--
-- `last_sample_at` est l'heure de la dernière mesure traitée. Seul ce qui est plus récent est ajouté :
-- une mesure déjà reçue, corrigée ou supprimée dans l'app ne revient jamais.
CREATE TABLE IF NOT EXISTS public.weigh_in_links (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  key_hash text NOT NULL UNIQUE CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  time_zone text NOT NULL DEFAULT 'Europe/Paris' CHECK (char_length(time_zone) <= 64),
  last_sample_at timestamptz,
  last_received_at timestamptz,
  last_message text CHECK (char_length(last_message) <= 300),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.weigh_in_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.weigh_in_links FROM anon;

DROP POLICY IF EXISTS "Users manage own weigh-in link" ON public.weigh_in_links;
CREATE POLICY "Users manage own weigh-in link" ON public.weigh_in_links
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
