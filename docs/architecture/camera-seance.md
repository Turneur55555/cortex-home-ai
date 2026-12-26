# La caméra de la séance

Demande de Nathan (26/12/2026) : que l'iPhone, posé devant lui, compte ses répétitions et l'aide à
reconnaître l'exercice. Trois conditions : allumée **seulement s'il le décide**, comptage sur
l'appareil, **trois propositions** au plus pour la reconnaissance.

## Ce qu'elle fait

1. « Compter avec la caméra », sur l'écran d'une série du Pilote. Le bouton n'existe que pour les
   exercices qu'elle sait compter (96 % des séries de Nathan depuis février 2026).
2. Le compte s'affiche en grand et s'entend (mêmes réglages de son que le repos). Quand le mouvement
   s'arrête, un décompte de trois secondes, puis la série est validée avec les répétitions vues et le
   repos part. « Combien de reps, en vrai ? » permet de corriger, comme sans caméra.
3. Pendant le repos, elle ne rend plus d'image ; elle reprend à la série suivante du **même**
   exercice. Exercice changé, écran quitté, app en arrière-plan, trois minutes sans personne : elle
   s'éteint, et ne se rallume que d'un toucher.
4. « Un autre exercice ? » envoie une image (quatre moments d'une répétition) à la fonction
   `scan-exercise`, qui propose trois exercices. Le choix ouvre l'exercice s'il est dans la séance,
   sinon l'ajoute.

## Le chemin d'une image

| Étape                                                    | Où                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------ |
| Allumer, éteindre                                        | `hooks/useBodyCamera.ts`                                           |
| Trouver le corps (MediaPipe, sur l'iPhone)               | `lib/camera/poseDetector.ts`, `assets/pose/`                       |
| Lire une image sur deux (15 par seconde)                 | `lib/camera/readSet.ts`                                            |
| Des points aux mesures : angles, longueurs en « bustes » | `lib/fitness/camera/body.ts`                                       |
| Quelles articulations suivre, selon le nom de l'exercice | `lib/fitness/camera/movements.ts`                                  |
| Compter                                                  | `lib/fitness/camera/repCounter.ts`                                 |
| Quatre moments pour l'IA                                 | `lib/camera/filmStrip.ts`                                          |
| L'écran                                                  | `components/fitness/pilot/PilotCamera.tsx`, `PilotSuggestions.tsx` |

Programme et modèle (15 Mo) sont servis par Icortex, chargés au premier usage, puis gardés hors
connexion par le Service Worker (cache `camera`).

## Comment elle compte

Chaque articulation suivie donne une mesure qui va et vient. Un demi-tour assez ample du côté de
l'effort est une répétition possible. Celles d'une série se ressemblent (ampleur, endroit, taille à
l'image, rythme) ; s'asseoir, saisir la barre ou marcher vers l'iPhone, non. Les mesures votent : un
bras caché par la machine ne décide pas seul.

La série se termine d'elle-même après un silence réglé sur le rythme du joueur (3,5 à 8 s), si au
moins 60 % des répétitions prévues sont là. Arrêtée plus tôt, elle attend « Série faite » : ce peut
être l'installation.

## Ce qui a été mesuré

Jeu de données [MM-Fit](https://zenodo.org/records/7672767) (CC-BY-4.0) : des séries filmées et
comptées à la main. L'exercice est passé par son nom français, comme dans l'app.

| Séries                                                                     | Exact | À une répétition près |
| -------------------------------------------------------------------------- | ----- | --------------------- |
| 84 séries, 3 personnes, modèle de l'app, 30 s d'installation avant chacune | 82 %  | 94 %                  |
| Les mêmes à 7,5 images par seconde                                         | 84 %  | 93 %                  |
| 556 séries, 21 séances, autre détecteur, moins précis                      | 78 %  | 94 %                  |

Par exercice (84 séries) : squats, fentes et rowing 100 % exacts ; curls 90 % ; développé épaules
89 % ; élévations latérales 86 % ; pompes 82 % ; relevés de buste 55 % (91 % à une près) ; extension
triceps derrière la tête 38 % (63 % à une près). Une série sur 84 s'est terminée toute seule pendant
l'installation. Fin automatique : 6,5 s après la dernière répétition (médiane).

Sous 7 images par seconde, le compte s'effondre (61 % exact à 5, 52 % à 4) : la caméra le dit et
s'éteint.

L'app entière a rejoué une série filmée de dix fentes dans Chrome et dans le moteur de Safari : dix
comptées, série validée, aucune requête vers un tiers.

## Ce qui n'a pas été mesuré

- **Un vrai iPhone, dans une vraie salle.** Lumière, monde derrière le joueur, machine qui le cache.
- **Les tirages et les poulies**, absents du jeu de données : vérifiés seulement sur les animations du
  catalogue, jouées dix fois (71 sur 74 justes à une répétition près).
- **La reconnaissance par l'IA** sur ces quatre images.

## Pièges

- `@mediapipe/tasks-vision` reste à **0.10.21**. À partir de la 1.0, elle envoie des statistiques à
  Google toutes les minutes, sans réglage pour le couper.
- Un réglage de `repCounter.ts` se change en mesurant, jamais à l'œil : ce qui améliore un exercice en
  dégrade souvent un autre. Deux séries filmées servent de garde-fou (`filmedSets.fixture.json`).
- Une fente n'est pas un squat : les jambes alternent, l'angle des hanches en compterait la moitié.
- Même mouvement, départ opposé : à la poulie, une extension triceps part bras pliés ; à l'haltère,
  bras tendus. Le mauvais côté compte une répétition de trop.
