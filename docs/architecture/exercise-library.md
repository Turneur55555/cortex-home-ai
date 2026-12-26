# La bibliothèque d'exercices

Depuis le 26/12/2026, les exercices de musculation viennent d'**Open Exercises Dataset** : 1 157 exercices, tous
animés, dans un seul style. Demande de Nathan : « supprime tous les exercices non faits avant et remplace par tous
ceux du 1 ». Elle remplace l'import `hasaneyldrm` (`exercises-dataset-integration.md`) et les dessins de
`exerciseIllustrations.ts`.

## La source

- <https://github.com/laurentwu/open-exercises-dataset>, commit `02e4fd1a`, version 0.2.0.
- Licence **CC BY 4.0** pour les données et les images : usage commercial permis, l'auteur se cite (page Profil, et
  sous chaque animation en plein écran), les changements se disent. Les nôtres : noms, groupes et consignes en
  français, un fond transparent rendu blanc, une vignette par exercice.
- Jamais les images de `hasaneyldrm/exercises-dataset` : elles sont à Gym visual, et copier le dépôt ne donne aucun
  droit dessus (son fichier NOTICE).

## Où vit quoi

| Quoi                                                  | Où                                                                                |
| ----------------------------------------------------- | --------------------------------------------------------------------------------- |
| L'animation, les muscles, « se compte au temps »      | `src/lib/fitness/exerciseLibrary.data.ts`, une ligne par nom                      |
| Les fiches : groupe, matériel, consignes, autres noms | `exercise_reference` (`dataset_source = 'laurentwu/open-exercises-dataset'`)      |
| Les images                                            | bucket public `exercise-catalog` : `animations/<id>.webp`, `thumbnails/<id>.webp` |

L'image se trouve **par le nom**, sans lire la base : elle s'affiche aussi pour un exercice personnel ou un nom de
programme, et hors connexion (le Service Worker la garde six mois). Elle passe devant la photo du joueur, qui reste
pour ce que la bibliothèque ne montre pas.

Un exercice déjà fait garde sa fiche, son nom, son historique et **ses muscles** : dans `PRACTISED`, une ligne sans
troisième colonne laisse répondre les règles de `muscleMapping.ts`.

## Changer quelque chose

- **Un nom, un muscle** : la ligne de `exerciseLibrary.data.ts`, et la fiche en base si le nom change.
- **Les images** : `scripts/exercise-images.mjs`, lancé par `exercise-images.yml` dès que ce script ou la liste
  change. Pour voir sans envoyer : `node scripts/exercise-images.mjs --out /tmp/images`.
- **Les exercices que l'app propose d'elle-même** : `EXERCISE_CATALOG`. Un test exige que chacun ait son animation.
