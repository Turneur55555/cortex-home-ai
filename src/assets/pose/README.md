# Modèle de posture de la caméra

`pose_landmarker_lite.task` : BlazePose « lite » (float16) de Google MediaPipe, licence Apache-2.0.
Trouve 33 points du corps sur une image ; Icortex en lit douze (`lib/fitness/camera/body.ts`).

- Source : <https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task>
- sha256 : `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`

Servi par Icortex plutôt que par Google : aucune requête vers un tiers, et la caméra marche hors
connexion une fois chargée.
