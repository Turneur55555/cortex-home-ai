# La bibliothèque d'exercices

Depuis le 26/12/2026, les exercices de musculation viennent d'**Open Exercises Dataset** : 1 157 exercices, tous
animés, dans un seul style. Demande de Nathan : « supprime tous les exercices non faits avant et remplace par tous
ceux du 1 ». Elle remplace l'import `hasaneyldrm` (`exercises-dataset-integration.md`) et les dessins de
`exerciseIllustrations.ts`.

## La source

- <https://github.com/laurentwu/open-exercises-dataset>, commit `02e4fd1a`, version 0.2.0.
- Licence **CC BY 4.0** pour les données et les images : usage commercial permis, l'auteur se cite (Réglages, « Crédits et licences », et
  sous chaque animation en plein écran), les changements se disent. Les nôtres : noms, groupes et consignes en
  français, un fond transparent rendu blanc, une vignette par exercice.
- Jamais les images de `hasaneyldrm/exercises-dataset` : elles sont à Gym visual, et copier le dépôt ne donne aucun
  droit dessus (son fichier NOTICE).

## Où vit quoi

| Quoi                                                  | Où                                                                                |
| ----------------------------------------------------- | --------------------------------------------------------------------------------- |
| L'animation, les muscles, « se compte au temps »      | `src/lib/fitness/exerciseLibrary.data.ts`, une ligne par nom                      |
| Les fiches : groupe, matériel, consignes, autres noms | `exercise_reference` (`dataset_source = 'laurentwu/open-exercises-dataset'`)      |
| Les images                                            | bucket public `exercise-catalog` : `animations/<id>.webp`, `thumbnails/<id>.webp`, `gold/<id>.webp` (cartes) |

L'image se trouve **par le nom**, sans lire la base : elle s'affiche aussi pour un exercice personnel ou un nom de
programme, et hors connexion (le Service Worker la garde six mois). Elle passe devant la photo du joueur, qui reste
pour ce que la bibliothèque ne montre pas.

Un exercice déjà fait garde sa fiche, son nom, son historique et **ses muscles** : dans `PRACTISED`, une ligne sans
troisième colonne laisse répondre les règles de `muscleMapping.ts`.

## Le remplacement du catalogue

Migration `20261226200000_exercise_library_replaces_never_done.sql`, répétée avant sur une copie des vraies données :

| Fiches de musculation                                | Avant | Après |
| ---------------------------------------------------- | ----: | ----: |
| Gardées : 123 déjà faites, 13 seulement en programme |   136 |   136 |
| Jamais faites, archivées                             | 1 335 |     0 |
| Créées depuis la bibliothèque                        |     0 | 1 080 |
| **Actives**                                          | 1 471 | 1 216 |

- « Déjà faite » vaut pour **tous les comptes** : une séance suffit. Les autres disciplines ne bougent pas.
- Les 77 exercices de la bibliothèque que l'app avait déjà ne sont pas créés une seconde fois : la fiche existante
  porte `config.library_id`. Une fiche seulement proche (« Tirage vertical gym80 ») n'emprunte que l'animation.
- Une fiche archivée garde son identifiant, donc tout lien vers elle ; son nom finit par « (archivé) » pour que la
  bibliothèque puisse le prendre.
- Trois programmes pointaient vers une fiche jamais faite au nom à moitié anglais : ils ont suivi leur équivalent.
- La note de la carte joueur est la même avant et après (rejouée sur les séances réelles).

### Revenir en arrière

La migration a copié l'état d'avant dans `exercise_reference_import_backup`. Ce bloc le remet : fiches, images,
programmes et liens. Une séance faite depuis sur une nouvelle fiche garde son nom et ses séries, sans fiche.

```sql
DO $$
DECLARE
  v_run uuid := (SELECT id FROM public.exercise_reference_import_runs
                 WHERE dataset_source = 'laurentwu/open-exercises-dataset' AND rolled_back_at IS NULL);
BEGIN
  -- Les programmes et les séances quittent les fiches créées.
  UPDATE public.workout_template_exercises t
  SET name = p ->> 'name', exercise_reference_id = b.exercise_reference_id
  FROM public.exercise_reference_import_backup b,
    jsonb_array_elements(b.row_data -> 'workout_template_exercises') AS p
  WHERE b.run_id = v_run AND t.id = (p ->> 'id')::uuid;
  UPDATE public.exercises SET exercise_reference_id = NULL WHERE exercise_reference_id IN (
    SELECT exercise_reference_id FROM public.exercise_reference_import_created WHERE run_id = v_run);
  -- Les fiches créées s'effacent, les autres reprennent leur état et leurs images.
  PERFORM * FROM public.restore_exercise_reference_import(v_run);
  UPDATE public.exercise_reference er SET archived_at = (b.row_data ->> 'archived_at')::timestamptz
  FROM public.exercise_reference_import_backup b
  WHERE b.run_id = v_run AND er.id = b.exercise_reference_id;
  DELETE FROM public.exercise_media m USING public.exercise_reference_import_backup b
  WHERE b.run_id = v_run AND m.exercise_reference_id = b.exercise_reference_id;
  INSERT INTO public.exercise_media
  SELECT r.* FROM public.exercise_reference_import_backup b,
    jsonb_populate_recordset(NULL::public.exercise_media, b.row_data -> 'exercise_media') AS r
  WHERE b.run_id = v_run;
END $$;
```

## Les consignes

Migration `20261226230000_exercise_library_french_steps.sql` : les 4 571 étapes d'origine, traduites en français une
pour une, dans `config.instruction_steps_fr` (onglet « Technique »). Même tutoiement que le reste de l'app.

- Seules les fiches qui **sont** l'exercice de la bibliothèque (`config.library_id`) en ont : 1 163 sur 1 216. Une fiche
  seulement proche reste sans texte plutôt qu'avec celui d'un autre geste ; l'onglet n'apparaît alors pas.
- Contrôlées : même nombre d'étapes, mêmes chiffres, aucune consigne de sécurité ni aide d'un partenaire perdue,
  orthographe et accords.
- Une consigne ne s'invente pas : corriger, c'est repartir du texte d'origine (`data/exercises` du dépôt source).

## Changer quelque chose

- **Un nom, un muscle** : la ligne de `exerciseLibrary.data.ts`, et la fiche en base si le nom change.
- **Les images** : `scripts/exercise-images.mjs`, lancé par `exercise-images.yml` dès que ce script ou la liste
  change. Pour voir sans envoyer : `node scripts/exercise-images.mjs --out /tmp/images`.
- **Les exercices que l'app propose d'elle-même** : `EXERCISE_CATALOG`. Un test exige que chacun ait son animation.
