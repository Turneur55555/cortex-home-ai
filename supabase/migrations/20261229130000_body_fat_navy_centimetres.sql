-- La masse grasse calculée au mètre (méthode U.S. Navy) se trompait d'unité jusqu'au 29/12/2026 : des
-- coefficients prévus pour des centimètres recevaient des pouces, soit environ 6 points de moins chez
-- un homme (voir src/lib/fitness/bodyFatMeasurements.ts). Les tours, la taille et le sexe qui ont servi
-- au calcul sont sur la ligne : on le refait, sans toucher à ce qui a été mesuré. Rejouable : le
-- résultat ne dépend que de la ligne.
UPDATE public.body_tracking
SET body_fat = round(
  (
    495 / (
      CASE body_fat_sex
        WHEN 'homme' THEN
          1.0324
          - 0.19077 * log((waist - neck)::numeric)
          + 0.15456 * log(body_fat_height_cm::numeric)
        ELSE
          1.29579
          - 0.35004 * log((waist + hips - neck)::numeric)
          + 0.22100 * log(body_fat_height_cm::numeric)
      END
    ) - 450
  )::numeric,
  1
)
WHERE body_fat_formula = 'navy_v1'
  AND body_fat_height_cm > 0
  AND (
    (body_fat_sex = 'homme' AND waist > neck)
    OR (body_fat_sex = 'femme' AND waist + hips > neck)
  );
