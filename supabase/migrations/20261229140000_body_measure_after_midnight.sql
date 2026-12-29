-- Une mesure notée entre minuit et 1 h (2 h l'été) était refusée : la date française a déjà un jour
-- d'avance sur celle de la base, qui est en UTC. Un jour de marge couvre tous les fuseaux.
ALTER TABLE public.body_tracking DROP CONSTRAINT IF EXISTS body_tracking_date_check;
ALTER TABLE public.body_tracking ADD CONSTRAINT body_tracking_date_check
  CHECK (date <= CURRENT_DATE + 1);
