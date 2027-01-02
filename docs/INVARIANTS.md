# Invariants CORTEX — les règles à ne jamais casser

**Ce document est court, et doit le rester.** Il ne contient QUE des décisions permanentes :
ce qui, s'il est cassé, produit une perte de données, une récompense fausse, un doublon ou une
régression de sécurité. Il ne raconte aucun chantier.

- L'**histoire** des chantiers (ce qui a été fait, quand, pourquoi, sur quelle branche) vit dans
  [`MEMORY.md`](../MEMORY.md), à la racine. Ce journal reste la mémoire longue du projet : il
  n'est jamais réécrit, seulement complété.
- Les **conventions de travail** (piliers RPG, direction artistique, workflow Git, stack) vivent
  dans [`CLAUDE.md`](../CLAUDE.md).
- Le présent document est le **filet de sécurité technique** : avant de modifier le moteur
  offline, la clôture de séance, la récompense ou les lectures Supabase, on le relit.

Chaque invariant indique **où il est appliqué** et **ce qui le vérifie**. Un invariant sans
garde-fou exécutable n'en est pas un : si vous en ajoutez un, ajoutez le test avec.

---

## 1. Le moteur offline

### 1.1 La file est FIFO, et le reste

`syncQueue` est ordonnée par `createdAt` (horloge **monotone** — `Date.now()` seul produirait des
égalités dans une rafale de taps, et le tri retomberait alors sur l'ordre des uuid).
**Ne jamais paralléliser la file** : l'ordre est ce qui garantit qu'un `create` parent parte avant
ses enfants.
Des créations qui se SUIVENT, même table (exercices, séries), peuvent partir en une requête : la
base les prend toutes ou aucune, et un refus les renvoie une par une.
→ `src/lib/offline/syncQueue.ts` (`nextMonotonicIsoTimestamp`, `listPendingOperations`),
`syncEngine.ts` (`groupedCreatesFrom`)
→ vérifié par `syncQueueResilience.test.ts`, `fitnessCoreOffline.test.ts`, `groupedCreates.test.ts`

### 1.2 Une opération n'est jamais perdue en silence

Succès = retirée. Échec réseau = conservée avec backoff. Conflit = retirée de la file mais
**archivée** dans `conflicts` jusqu'à arbitrage explicite. Plafond de tentatives = `blocked`,
jamais supprimée.
→ `src/lib/offline/syncEngine.ts`
→ vérifié par `offlineSync.test.ts`, `syncRetryBounds.test.ts`

### 1.3 `blocked` est une dépendance VIVANTE

Une opération `blocked` retient la barrière de dépendance (`dependsOnRecords`) exactement comme une
opération `pending`. C'est volontaire : elle n'atteindra jamais le serveur sans décision de
l'utilisateur, donc l'écriture qui en dépend ne doit pas partir. Un conflit non résolu compte
pareil.
→ `src/lib/offline/syncQueue.ts` (`hasLiveDependencies`, `LIVE_OPERATION_STATUSES`)
→ vérifié par `blockedDependencies.test.ts`, `syncQueueDependencyBarrier.test.ts`

### 1.4 Prise de possession atomique

`claimOperation` lit et écrit dans une seule transaction IndexedDB : deux onglets ne peuvent pas
envoyer la même opération. Aucun prédicat préalable ne remplace ce claim.
→ `src/lib/offline/syncQueue.ts`

### 1.5 Un seul driver, une seule passe

Les effets du moteur (poll, retour réseau) sont portés par `OfflineSyncDriver`, monté **une seule
fois** au niveau authentifié. `runSyncQueueOnce` porte le verrou de passe unique. L'UI de
synchronisation est purement lectrice, et vit **uniquement** dans les Réglages, derrière Corps — elle ne
s'impose jamais par-dessus l'écran courant.
→ `src/lib/offline/syncRuntime.ts`, `src/hooks/useOfflineSync.ts`
→ vérifié par `components/profile/syncUiPlacement.test.ts` (garde-fou de convention),
`offline/syncFlushLock.test.ts`

### 1.6 Déconnexion : purge et garde

`signOut` purge les données offline du compte sortant (`purgeUserOfflineData`) et vide le cache
React Query. Avant cela, l'utilisateur est averti s'il reste du travail non synchronisé.
→ `src/hooks/use-auth.tsx`, `src/lib/offline/signOutGuard.ts`

### 1.7 Le plan de la semaine : jamais d'UNIQUE, jamais d'état stocké

`weekly_plan_days` (le plan « Mon rythme ») est branchée sur `createOfflineRepository`, donc un
jour peut être créé hors ligne sur deux appareils. Deux règles en découlent :

- **Aucune contrainte `UNIQUE (user_id, day_of_week)`.** Une violation d'unicité que le moteur ne
  connaît pas est classée _définitive_ (`classifyUniqueViolation`) : l'opération passerait `blocked`
  et allumerait le point d'attention de Corps pour un simple changement de planning. Le doublon se
  départage **à la lecture** (`resolveWeeklyPlan` : la ligne valide la plus récente gagne) et
  l'écriture le nettoie au passage.
- **L'état fait / à faire n'est jamais stocké.** Il se dérive à la lecture des séances de
  musculation terminées de la semaine (`buildWeekView`) : rien à réconcilier, rien qui puisse
  diverger de la réalité.

Corollaire : `template_id` est `ON DELETE SET NULL` et **aucun `CHECK` n'exige qu'il soit non nul**,
sinon supprimer un modèle serait bloqué par le planning.
Une écriture de jour envoie toujours les trois champs de contenu (`kind`, `muscle_groups`,
`template_id`) dans le même patch, sans quoi le `CHECK` de cohérence refuserait un « repos » portant
encore un `template_id` — encore une opération `blocked`.
→ `supabase/migrations/20260930120000_weekly_plan_days.sql`, `src/lib/fitness/weeklyPlan.ts`,
`src/hooks/useWeeklyPlan.ts` (`writePlanDay`)
→ vérifié par `weeklyPlan.test.ts` (scan de la migration : ni `UNIQUE`, ni colonne d'état, ni
`CHECK` exigeant `template_id`), `hooks/useWeeklyPlan.test.ts` (patch complet, doublon nettoyé,
écritures simultanées d'un même jour)

Même règle pour `nutrition_day_closures` (la « journée bouclée », 01/11/2026) : branchée sur le
moteur offline, **sans `UNIQUE (user_id, date)`** et **sans colonne d'état** — « au moins une ligne »
= bouclée, rouvrir = supprimer les lignes de la date.
→ `supabase/migrations/20261101120000_nutrition_day_closures.sql`,
`src/hooks/useNutritionDayClosures.ts` (`writeNutritionDayClosure`, écriture sérialisée)
→ vérifié par `lib/nutrition/dayCompletion.test.ts` (scan de la migration),
`hooks/useNutritionDayClosures.test.ts` (hors ligne, doublon, réouverture)

### 1.8 Le Service Worker part dans le dossier PUBLIÉ

Sur Lovable, le site est construit dans `dist/client` ; en local et en CI, dans `.output/public`.
Les étapes post-build (shell `offline.html`, `sw.js`) ne codent **jamais** ce dossier en dur : elles
passent par `resolvePublicDir()`, alignée sur la détection du paquet `@lovable.dev/vite-tanstack-config`.
Sinon le build reste vert et `/sw.js` répond 404 en production (constaté jusqu'en octobre 2026 :
aucun démarrage hors connexion possible). `generate-sw` échoue si le dossier visé ne contient pas le
site construit.
→ `scripts/build-output.mjs`, `scripts/generate-sw.mjs`, `vite.offline-shell.config.ts`
→ vérifié par `scripts/build-output.test.mjs` (dont l'alignement sur le source du paquet Lovable)

### 1.9 Le Service Worker ne remplace jamais l'app en ligne

Les navigations passent **par le réseau d'abord** ; `offline.html` n'est servi qu'en secours, quand
le réseau échoue. Jamais de `navigateFallback` Workbox : il sert le shell précaché pour TOUTE
navigation, même en ligne — le jour où `sw.js` a enfin été publié (27/10/2026), plus aucun module
n'était accessible. Les navigations vers `/_serverFn/*` et `/api/*` ne reçoivent jamais le shell.
→ `scripts/generate-sw.mjs` (première règle de `runtimeCaching` : `NetworkOnly` + `precacheFallback`)
→ vérifié par `scripts/generate-sw.test.mjs` (« navigations : réseau d'abord… »)

Le shell offline monte sa racine React sur `document`, **jamais** sur une div du `<body>` : la route
racine rend elle-même `<html>/<body>` (singletons React) ; montée dans `#offline-root`, la racine
était contenue dans son propre `<body>` et tout portail vers `document.body` figeait la page en
boucle infinie (Nutrition inaccessible le 28/10/2026).
→ `src/offline-client.tsx` → vérifié par `src/offline-client.test.ts`

### 1.10 Le parcours de séance n'est jamais chargé en différé

Les morceaux lourds (graphiques, feuilles IA, catalogue) se chargent à la demande
(`lazyWithPreload` + `DeferredPart`), puis sont préchargés pendant un temps mort pour que le Service
Worker les mette en cache. Mais un morceau différé jamais encore chargé est introuvable si le réseau
tombe : démarrer, saisir, se reposer, terminer et voir sa récompense restent dans le paquet initial.
Un morceau différé qui ne charge pas affiche un repli **local**, jamais l'écran d'erreur global.
→ `src/components/shared/lazyWithPreload.ts`, `src/components/shared/DeferredPart.tsx`
→ vérifié par `components/fitness/sessionPathEager.test.ts`, `components/shared/DeferredPart.test.tsx`

### 1.11 Une réponse serveur périmée n'annule jamais une écriture confirmée

Une lecture serveur est une photo prise à son départ. Si la file envoie une ligne pendant que la
réponse revient, cette réponse est périmée pour cette ligne : l'appliquer dévaliderait une série,
effacerait une ligne neuve ou ressusciterait une ligne supprimée. `syncStatus` ne protège plus à ce
moment-là, l'écriture est déjà `synced`. Toute lecture qui remplit le store local prend donc un
repère **avant** de partir (`readMarker`) et le remet à `hydrateEntitiesFromServer`, qui ignore les
lignes confirmées depuis. Un compteur, jamais une heure : aucun écart d'horloge ne le fausse.
→ `src/lib/offline/confirmedWrites.ts`, `src/lib/offline/repository.ts` (`marker`, obligatoire dans
le type : l'oublier ne compile pas)
→ vérifié par `offline/staleServerRead.test.ts`

### 1.12 Un écran n'attend jamais le réseau pour montrer ce que l'appareil sait

Une lecture offline-first rend la main dès que le store local a de quoi répondre ; la relecture
serveur se fait derrière, et l'écran ne se relit que si elle apporte du neuf. Le serveur n'est
attendu que si l'appareil n'a RIEN à montrer (un faux « aucune séance » serait pire). Attendre
d'abord laissait Séances vide de 3 à 46 s, et indéfiniment sur un réseau qui ne répond pas.
→ `src/lib/offline/repository.ts` (`refresh`), `src/hooks/use-fitness.ts`
(`refreshWorkoutsLocalFirst`), `src/lib/offline/localDataChanges.ts`
→ vérifié par `offline/instantDisplay.test.ts`

### 1.13 Une connexion IndexedDB morte se rouvre

iOS coupe IndexedDB quand l'app reste en arrière-plan. `getOfflineDb` vérifie la connexion à chaque
appel et la rouvre : la garder rendait toute saisie impossible jusqu'au redémarrage de l'app.
→ `src/lib/offline/db.ts` → vérifié par `offline/instantDisplay.test.ts` (« connexion coupée »)

### 1.14 L'image d'un exercice ne dépend pas du réseau

À la salle, le mouvement s'affiche même sans réseau. L'animation se trouve **par le nom** de l'exercice, dans une
liste embarquée : jamais par une lecture en base. Une fois vue, le Service Worker la garde six mois, dans son propre
cache, avant la règle Supabase qui oublie tout en cinq minutes ; il ne garde que des réponses lisibles (200), sinon
une image absente un jour le resterait. Tout exercice que l'app propose d'elle-même (`EXERCISE_CATALOG`) y a sa ligne.
→ `src/lib/fitness/exerciseLibrary.ts`, `scripts/generate-sw.mjs` (cache `exercise-images`)
→ vérifié par `exerciseLibrary.test.ts`, `scripts/generate-sw.test.mjs`

### 1.15 Un repas enregistré est une seule ligne

`saved_meals.items` porte les aliments du repas ; `saved_meal_items` n'est qu'une copie tenue par la base, que l'app
n'écrit jamais. Le moteur rejoue une ligne à la fois : deux tables, ce serait un repas sans ses aliments au premier
échec entre les deux envois.
→ `src/hooks/use-saved-meals.ts`, trigger `copy_saved_meal_items`
→ vérifié par `offline/savedMealsOffline.test.tsx`

---

## 2. Séance : unicité, numérotation, clôture

### 2.1 Une seule séance active à la fois

Trois niveaux, complémentaires, aucun ne remplace les autres :

1. **local** — `assertNoActiveWorkout` avant toute création ;
2. **section critique** — garde + création sérialisées par utilisateur, sinon deux démarrages
   rapprochés lisent tous deux l'état d'avant la première écriture ;
3. **serveur** — index unique partiel `workouts_one_active_per_user`, seul recours contre la
   course entre deux appareils.
   → `src/hooks/use-fitness.ts` (`assertNoActiveWorkout`), `src/lib/fitness/activeWorkoutStart.ts`
   → vérifié par `activeWorkoutStart.test.ts`, `offline/activeWorkoutStartOffline.test.ts`

### 2.2 `set_number` — allocation locale sérialisée + remappage serveur

`exercise_sets` porte `UNIQUE (exercise_id, set_number)` et le numéro est choisi **côté client**
(une série doit être créable hors ligne). Deux collisions distinctes, deux remèdes :

- même contexte → `allocateSetNumber` sérialise le calcul et l'écriture ;
- contextes différents → remappage `23505` à la synchronisation, **sans perte**.
  **Ne jamais toucher à l'un en croyant corriger l'autre.**
  → `src/lib/fitness/setNumberAllocation.ts`, `src/lib/offline/uniqueSequenceRemap.ts`
  → vérifié par `setNumberAllocation.test.ts`, `exerciseSetUniqueCollision.test.ts`

### 2.3 Le verrou de clôture est INTERNE à la mutation

`runExclusiveSessionClosure` refuse une seconde clôture (terminer/annuler) pour une même séance,
quel que soit le point d'entrée. Les `disabled` à l'écran ne font que **refléter** ce verrou : ils
ne le remplacent jamais.
→ `src/lib/fitness/sessionClosure.ts`
→ vérifié par `sessionClosure.test.ts`, `components/fitness/ActiveWorkoutView.closure.test.tsx`

### 2.3 bis Le récap de clôture écrit SOUS le verrou, avant toute lecture

« Terminer » ouvre un récap (`lib/fitness/closureReview.ts`) : les séries saisies mais non
cochées sont tranchées par le joueur (« les compter » → validées, « terminer sans elles » →
retirées ; une série sans répétitions est toujours retirée), et la durée affichée est celle qui sera
enregistrée (corrigeable, 1-240 min). Ces écritures passent **dans** `runExclusiveSessionClosure`,
**avant** la lecture du store local : la barrière `dependsOnRecords` retient donc la clôture
derrière les séries comptées, et le trigger XP les voit. Jamais de choix silencieux à la place du
joueur.
→ `src/hooks/use-fitness.ts` (`useFinishWorkout`, option `closure`), `SessionClosureSheet.tsx`
→ vérifié par `closureReview.test.ts`, `offline/sessionClosureOffline.test.ts` (« Récap de
clôture »), `ActiveWorkoutView.closure.test.tsx` (« récap de clôture »)

Le Pilote clôt **seul** une séance finie, sans récap, à une condition : il ne reste rien à trancher.
Toutes les séries validées, une séance préparée d'avance et jamais reprise, une durée plausible. La
durée enregistrée est celle **affichée** pendant le compte à rebours, et un toucher le repousse. Une
séance construite en route n'a pas de fin connue : quand ses séries sont faites, le gros bouton mène à
l'exercice suivant, et « Terminer la séance », à côté, passe par le récap. Un bouton qui termine ne
prend jamais la place de celui qu'on vient de toucher série après série.
→ `src/components/fitness/pilot/PilotDone.tsx`, `src/lib/fitness/pilot.ts` (`isPlannedSession`)
→ vérifié par `components/fitness/pilot/PilotView.test.tsx` (« la fin »),
`ActiveWorkoutView.closure.test.tsx` (« clore depuis le Pilote »)

### 2.4 Une saisie invalide n'atteint jamais la donnée métier

Trois issues, jamais quatre : vide → `null` assumé ; valeur exploitable → écrite normalisée ;
saisie inexploitable → **rien n'est écrit** et le champ revient à la valeur enregistrée. Un `NaN`
ou une valeur hors bornes partie en base devient une opération `blocked`, donc une séance retenue.
→ `src/lib/fitness/sets.ts` (`parseSetFieldInput`), `pilot/NumberPad.tsx` (le seul pavé de la séance)
→ vérifié par `sets.test.ts`, `program/ProgramView.test.tsx` (« une saisie hors bornes »)

### 2.5 Une séance démarre aux charges de la dernière fois

La plus récente des deux vérités gagne : la dernière séance terminée qui contient l'exercice, ou le
modèle s'il a été réglé **depuis**. Les valeurs figées d'un modèle ne préparent jamais une séance à
elles seules : elles vieillissent, et l'app enregistre alors des baisses qui n'ont pas eu lieu. Une
charge pas notée (`null`) n'est pas « au poids du corps » (0) : c'est l'historique qui tranche. La
liste, le planning, l'écran d'avant séance et « Commencer » lisent tous les mêmes `planned_sets`.
→ `src/lib/fitness/startingSets.ts`, `src/hooks/useWorkoutTemplates.ts`
→ vérifié par `startingSets.test.ts`, `offline/startingSetsOffline.test.tsx`

### 2.6 Une marque à battre n'est jamais préremplie

Avant la séance, trois marques au plus : un exercice bloqué depuis au moins trois séances, une
répétition de plus à la même charge, sur une seule série. Jamais une charge plus lourde. Les séries
préparées restent celles de la dernière fois ; en « Déjà faite ? », seule la réponse « Passée » écrit
la répétition de plus. L'app ne suppose jamais un record.
→ `src/lib/fitness/sessionMarks.ts`, `DoneSessionSheet.tsx` (`MarksQuestion`)
→ vérifié par `sessionMarks.test.ts`, `DoneSessionSheet.test.tsx`

### 2.7 Une série au temps est UNE répétition, tenue

Farmer's Carry, chaise, planche : `duration_seconds` porte les secondes et `reps` vaut toujours 1.
Un tonnage, une jauge ou une clôture qui ignore le temps reste donc juste ; une charge n'est jamais
multipliée par des secondes. Copier une série, c'est copier son temps (`effortOf`) : recopier
seulement `reps` et `weight` en ferait une répétition. Des secondes ne se comparent pas à des
répétitions, et rien n'impose l'unité : le premier temps saisi suffit, l'exercice y reste.
→ `src/lib/fitness/timedSets.ts`
→ vérifié par `timedSets.test.ts`, `offline/startingSetsOffline.test.tsx` (« garde son temps »)

### 2.8 Une séance finie se rouvre et se corrige, sans rien perdre

« Reprendre » (l'écran de fin, ou le menu de la séance, le jour même) la rend active : ses séries faites le
restent, et son chrono repart de ce qu'elle avait duré (`metadata.resumed`). La base retire d'elle-même ce que
la clôture avait versé (`trg_reverse_xp_on_workout_uncomplete`), la prochaine clôture le verse. Un changement
d'état attend les précédents dans la file (`dependsOnRecords` sur la séance elle-même) : une reprise qui
dépasserait une clôture encore en attente refermerait la séance en plein entraînement.
Corriger une série, en ajouter une, ou ajouter un exercice oublié écrit de **vraies séries**, faites, et recale
le résumé de l'exercice. Jamais un résumé seul : son tonnage resterait à zéro. Sans plus aucune série,
l'exercice quitte la séance.
→ `src/hooks/usePastSession.ts`, `src/lib/fitness/sessionDuration.ts` (`withResume`, `runningSince`)
→ vérifié par `offline/pastSessionOffline.test.tsx`, `sessionDuration.test.ts`,
`fitness/SeancesTab.chroniques.test.tsx` (« la fin d'une séance »)

### 2.9 Les séries faites se lisent d'une seule façon

`performedSets` rend les séries faites d'un exercice, et tout le reste en part : page, image, records, carte
joueur, modèles, calories. Des séries cochées avec un effort ; à défaut, la ligne notée en résumé ; un exercice
prévu et pas fait ne compte nulle part. Chaque écran relisait la ligne à sa façon : la même séance comptait 23,
17, 12 ou 3 séries.
→ `src/lib/fitness/performedSets.ts`
→ vérifié par `performedSets.test.ts` (« une séance compte pareil partout »)

### 2.10 Une salle ne s'invente pas

Une séance qui démarre sans dire où prend la salle habituelle (`usualGym` : celle de la même séance, sinon la
dernière notée, sur deux mois), jamais une salle écrite dans le code. Sans rien pour le dire, elle reste inconnue
et s'ajoute d'un toucher : les records par salle n'ont de sens que si la salle est vraie.
→ `src/lib/fitness/gym.ts`, `src/hooks/use-fitness.ts` (`startActiveWorkout`)
→ vérifié par `gym.test.ts`, `offline/startingSetsOffline.test.tsx` (« la salle habituelle »)

---

## 3. Récompense et progression (RPG)

### 3.1 Le serveur est l'unique autorité sur l'XP

Le montant d'XP est décidé par le trigger `award_xp_on_workout_complete`, déclenché quand
`workouts.status` passe à `'completed'` **en base**. Aucun montant n'est jamais calculé côté
client.

### 3.2 L'écran de fin de séance n'attend jamais le serveur

Le combat, ce que la séance fait bouger sur la carte et les records sont calculés sur l'appareil :
l'écran est complet hors connexion. Il n'affiche ni XP, ni rang, ni grade (§3.4).
→ `src/components/fitness/session/SessionRewardScreen.tsx`
→ vérifié par `SessionRewardScreen.test.tsx`

### 3.3 La progression vient de l'entraînement

L'XP ne récompense **que** l'entraînement réellement effectué (muscu-primaire). Le montant vient
du catalogue serveur, jamais du client — c'est l'invariant 3.1 qui le garantit.
Un **cours encadré** (Lagree, `metadata.course`) vaut `workout_course` : 50 XP, plafond 100 par
semaine — moins qu'une séance de musculation (100), plus qu'une séance de soutien (25, plafond 75).
Il ne verse ni séance muscu, ni série, ni progression d'exercice.
→ `docs/architecture/rpg-vision-et-r1-niveau-personnage.md`,
`supabase/migrations/20261104150000_course_templates_and_xp.sql`
→ vérifié par `src/lib/fitness/courses.test.ts` (« économie du cours », scan de la migration)

### 3.4 Cinq systèmes abandonnés, jamais réintroduits

- **RPE / RIR** — supprimé le 02/07/2026 (colonne `exercise_sets.rpe` droppée, aucune valeur non
  nulle). CORTEX ne collecte que charge, répétitions et série validée. Ni champ de saisie, ni
  entrée de calcul.
- **Saisons** — abandonnées le 30/09/2026. Points de Saison, paliers et track saisonnier n'ont
  jamais tourné en production : aucun PS n'a été versé à quiconque. Le pilier RPG « aller au bout
  de la saison » a été retiré en même temps (`CLAUDE.md` n'en compte plus que trois).
- **Rang, grades, rang par exercice et XP à l'écran** — retirés le 25/12/2026 à la demande de Nathan :
  la carte joueur (§3.6) est la seule progression montrée. La base garde tables, triggers et montants
  (`user_stats`, `xp_events`, `rank_promotions`) : rien n'est effacé, l'export les contient toujours.
- **Dressing** — supprimé le 29/12/2026 à la demande de Nathan : écrans, fonction serveur, tables et photos.
- **Séances de cardio, d'HYROX et de course** — retirées le 29/12/2026 : il ne fait que de la musculation, et
  « Tous les exercices » ouvre le catalogue sans rien demander avant. Rameur, SkiErg et tapis y restent des
  exercices comme les autres. Les anciennes séances se relisent (`lib/fitness/pastSession.ts`). Les cours
  encadrés (Lagree, §3.3) ne sont pas concernés.

→ `supabase/migrations/20260702100030_seances_status_completed_drop_rpe.sql`,
`supabase/migrations/20260930090000_drop_seasons_and_dead_tables.sql`
→ `docs/archive/2026-07-17-rpg-saisons.md` (archive, portant son bandeau d'abandon)
→ vérifié par `src/lib/fitness/rpg/abandonedSystems.test.ts` (scan du code source : toute
réintroduction fait échouer la suite)

### 3.5 Une séance saisie après coup suit le chemin d'une séance en direct

Jamais un INSERT déjà `completed` : le trigger d'XP s'exécuterait AVANT l'arrivée des exercices
et des séries (FIFO), sans jamais se redéclencher (garde `OLD.status IS DISTINCT FROM
'completed'`) — XP de record et de progression perdues, historique sans série détaillée (mesuré :
séances rattrapées des 26 et 27/10/2026). `useLogDoneWorkout` (« Je l'ai faite ») crée la séance
ACTIVE sous la garde §2.1, écrit exercices et séries cochées, puis clôt par une opération SÉPARÉE
(`neverMergeIntoPendingCreate`) retenue par `dependsOnRecords` sur tous ses enfants — la même
garantie que `useFinishWorkout`.
Même chemin pour un cours enregistré d'un toucher (« J'y étais », `useLogCourseFromTemplate`,
`hooks/useWorkoutTemplates.ts`) → vérifié par `offline/logCourseOffline.test.tsx`.
« La noter après coup », depuis une séance passée, et une séance lue dans un document passent par là aussi.
Seul l'import d'Apple Santé écrit des séances déjà terminées : elles n'ont ni exercice ni série.
→ `src/hooks/use-fitness.ts` (`useLogDoneWorkout`), `src/lib/fitness/doneSession.ts`
→ vérifié par `lib/offline/logDoneWorkoutOffline.test.tsx` (ordre et forme de la file, « aucun autre chemin »)

### 3.6 La carte joueur ne monte pas sans progrès réel

Les stats de la carte se remplissent avec les séries, les cours et les marques battues, mais à chaque
**palier** (60, 70, 80, 85, 90, 95 : table `PALIERS`) un muscle attend d'avoir assez de semaines
travaillées ET assez de marques battues. Sans cette règle, 99 s'obtiendrait par simple présence. Huit
cours valent une marque, trois au plus : le Lagree seul s'arrête à 80. Le travail fait pendant
l'attente va en réserve (3 points au plus) et n'est pas perdu. Une stat ne baisse jamais, et la carte,
calcul client, ne verse jamais d'XP (§3.1).
L'**Accueil** montre la carte et ses jauges, sans aucune condition ; elles se lisent dans Progrès,
« Tes paliers » (`components/progress/PaliersSection.tsx`).
→ `src/lib/fitness/rpg/playerCard.ts`
→ vérifié par `playerCard.test.ts` (« jauge et paliers ») et `ProfileHeroCard.test.tsx`

### 3.7 Une statistique se calcule sur tout l'historique

`useWorkouts` rend les 60 dernières séances : assez pour aujourd'hui et la semaine. Un total, un
record ou un bilan passe par `useTrainingHistory`. Sur 60 séances, chaque nouvelle en efface une
ancienne et l'app annonce de faux records, pendant la séance aussi. L'hydratation descend jusqu'au départ de la carte.
→ `src/hooks/use-fitness.ts`, `ActiveWorkoutView.tsx`
→ vérifié par `lib/fitness/progress.test.ts`, `ActiveWorkoutView.record.test.tsx`

### 3.8 Une seule règle dit qu'un exercice stagne

Un exercice est bloqué quand sa meilleure série se répète à l'identique trois séances de suite, et la consigne est
toujours la même marque : une répétition de plus. Deux règles côte à côte demandaient, pour le même exercice, une
répétition de plus en haut de Progrès et moins de charge plus bas ; une seule faute de frappe sur une charge faisait
« stagner » toutes les séances suivantes.
L'avis du coach, sur la fiche d'un exercice, donne la même marque : jamais « +2,5 kg », c'est au joueur d'en décider.
Une séance proposée par le coach, même composée par l'IA, part des charges de la dernière fois.
→ `src/lib/fitness/rpg/playerCard.ts` (`stalledExercises`), `src/components/progress/ProgressView.tsx`,
`src/lib/fitness/analysis/recommendations.ts`, `src/lib/fitness/coachCards.ts` (`composedCard`)
→ vérifié par `rpg/playerCard.test.ts` (« l'exercice qui stagne »), `progress/ProgressView.test.tsx`,
`analysis/engine.test.ts`, `coachCards.test.ts`, `engines/composeSession.test.ts`

### 3.9 Une durée inconnue ne s'additionne pas

Une séance restée ouverte n'a pas duré quatre heures : au-delà de `MAX_PLAUSIBLE_SESSION_MINUTES`, on ne sait pas. Un
total de temps ne compte que les durées connues, et dit combien de séances il laisse de côté.
→ `src/lib/fitness/sessionDuration.ts` (`plausibleDurationMinutes`), `src/lib/fitness/progress.ts`
→ vérifié par `progress.test.ts`

### 3.10 Une charge est gagnée quand on la refait

L'escalier d'un exercice ne gagne une marche que si la séance suivante la tient aussi : une faute de frappe (25 kg entre
deux séances à 5) ou un essai sans lendemain n'en est pas une. On se tient sur la charge de la dernière séance, même si on
est monté plus haut : l'app ne montre pas un niveau qu'on n'a plus. Une séance sans charge notée ne dit rien du niveau.
→ `src/lib/fitness/stairs.ts`
→ vérifié par `stairs.test.ts`, `components/fitness/ExerciseSheet.test.tsx`

### 3.11 Le coach propose de vraies séances

Une carte du coach se connaît avant d'être choisie : une séance sauvegardée, une séance déjà faite, ou des exercices de
base. Elle ne demande pas le réseau et n'invente aucune charge (`null` : à trouver). La séance que le plan prévoit
aujourd'hui passe devant, et « prêt » veut dire ce que dit la carte de récupération affichée sur la même page, pour tous
les muscles que la séance travaille vraiment : des triceps faits le matin, et « Bras » attend. « Sur mesure » tient dans
le temps demandé : l'IA reçoit un nombre de séries compté au rythme du joueur, et les exercices qu'il fait pour les
muscles demandés. La séance porte le nom de la demande, et chaque exercice celui que le joueur lui donne : renommé par
l'IA, il perdrait sa charge et son passé.
→ `src/lib/fitness/coachCards.ts`, `src/lib/fitness/engines/composeSession.ts`, `src/components/fitness/coach/CoachCards.tsx`
→ vérifié par `coachCards.test.ts`, `composeSession.test.ts`, `senseiAutoProfile.test.ts` (« les muscles demandés »),
`coach/CoachCards.test.tsx`, `sessionPathEager.test.ts`

---

## 4. Lectures Supabase

### 4.1 Aucune lecture non bornée

PostgREST tronque toute réponse à `max-rows` **en silence**. Une lecture de référentiel doit passer
par `fetchAllRows`/`fetchAllRowsForIds` (complétude **prouvée** par `count: "exact"`, jamais
déduite d'une page plus courte que demandée), ou porter `single`/`maybeSingle`/`limit`/`range`.
Tout appelant de `fetchAllRows` termine ses `order(...)` par `order("id")` : sans ordre total, deux
pages peuvent doublonner une ligne et en omettre une autre.
→ `src/lib/supabase/pagedRead.ts`
→ vérifié par `check:bounded-reads` (baseline à cliquet, `scripts/bounded-reads-baseline.json`)

### 4.2 `types.ts` est un artefact généré

La base fait foi. Migration → merge → `npm run gen:types` → commit. **Jamais d'édition à la main.**
→ `docs/architecture/supabase-types-source-of-truth.md`

### 4.2 bis Le catalogue commun d'exercices est en lecture seule

`exercise_reference` ne s'écrit jamais depuis l'app (CTX-06) : la base refuse, sans message à l'écran.
Un exercice inconnu va dans `user_exercise_reference` ; son identité reste son nom (`identityKey`).
→ `src/services/exerciseResolution.ts` → vérifié par `exerciseResolution.test.ts`

### 4.3 L'export est complet, ou il échoue

Toute table portant un `user_id` est exportée ou écartée exprès (`NOT_EXPORTED`), et lue jusqu'au
total annoncé par la base. Une table illisible fait échouer l'export : jamais de fichier incomplet
présenté comme « toutes vos données ».
→ `src/lib/health/exportData.ts` → vérifié par `exportData.test.ts` (confronté à `types.ts`)

---

## 5. Conventions de code non négociables

- `/src/lib/**` : logique pure — **zéro** import React, Supabase ou IndexedDB, **zéro** couleur,
  **zéro** slug d'UI dans le domaine.
- `/src/hooks/**` : connexion Supabase. `/src/components/**` : UI seulement.
- Jamais de doublon de composant, jamais de réintroduction d'un composant supprimé.
- L'app a **un seul thème, l'or**, fixe : tokens de `styles.css`, et `components/rpg/appTheme.ts` pour les
  halos et dégradés en style inline. L'or se mélange à un gris en `oklab`, jamais en `oklch` : le gris y
  porte la teinte 0 et rend l'or bordeaux → vérifié par `appTheme.test.ts`
- **Aucun échafaudage de diagnostic dans `src/`** : ni mode DEBUG activé en dur, ni bloc « TEST
  TEMPORAIRE », ni image de contrôle externe (`placehold.co`). Un diagnostic se mène sur une
  branche ou derrière une variable d'environnement. (Un montage iOS laissé sur `main` le
  31/07/2026 a circulé deux mois dans l'affiche de record partagée.)
  → vérifié par `src/lib/shippedDiagnostics.test.ts`
- **Une seule capture d'image** : toute carte exportée passe par `lib/share/shareImage.ts`
  (partage natif, repli en téléchargement, résultat explicite) et son cadre d'export signé
  (`components/share/ShareExportFrame`). Aucun autre fichier n'importe `html-to-image`.
  → vérifié par `src/lib/share/singleCapturePath.test.ts`
- **Une fonction serveur appelée par l'app est redéployée par la CI** : toute fonction de
  `supabase/functions/` nommée dans `src/` figure dans `.github/workflows/deploy-functions.yml`,
  sauf une liste d'exceptions connues qui ne peut que diminuer. (Jusqu'au 01/12/2026,
  `nutrition-analysis` et `food-lookup` n'y étaient pas : leur code du dépôt n'atteignait jamais
  la production.)
  → vérifié par `src/lib/edgeFunctionsDeployed.test.ts`
- **Une panne passagère de l'IA se retente côté serveur** (`_shared/ai.ts` : trois nouveaux essais, 1, 2 puis 4 s) avant de
  dire « indisponible ». Seulement les 5xx : un quota atteint ou une demande refusée se répéterait. (Le 30/12/2026, au
  moins 4 appels sur 13 refusés en une heure par Google, « high demand ».)
  → vérifié par `supabase/functions/_shared/ai.test.ts`
- **Aucun test désactivé** hors des deux fichiers d'intégration env-gated
  (`security/rls.test.ts`, `nutrition/nutritionMealCheck.test.ts`) — la CI échoue sinon.
- Mobile first, toujours.

---

## 6. Nutrition

### 6.1 Une journée incomplète n'entre dans aucune moyenne

Une journée nutrition ne compte dans une moyenne (historique 7 / 30 j) ni dans le TDEE observé
que si elle est **complète** : bouclée par le joueur, ou déjeuner ET dîner saisis (le dîner seul
suffisait jusqu'au 26/12/2026). Une journée entamée sans l'un ni l'autre est une **absence de donnée, jamais une sous-consommation** (mesure du 01/11/2026 :
dîner saisi 7 jours sur 27, moyenne affichée 1 091 kcal pour des journées réelles à ~1 800). Une
journée vide n'est jamais comptée comme « 0 kcal ». La complétude se dérive à la lecture, elle
n'est jamais stockée.
→ `src/lib/nutrition/dayCompletion.ts` (`dayCompletion`, `completeDates`,
`averageOverCompleteDays`), `src/lib/fitness/adaptiveTdee.ts` (`completeDates`)
→ vérifié par `lib/nutrition/dayCompletion.test.ts`, `lib/fitness/adaptiveTdee.test.ts`
(« journées nutrition incomplètes »)

Même règle côté serveur pour l'analyse des micronutriments (`nutrition-analysis`) : apport moyen
par journée COMPLÈTE, jamais divisé par la période. L'edge function ne pouvant pas importer `src/`,
elle garde une copie de la règle, dont l'équivalence avec celle du client est testée.
→ `supabase/functions/_shared/day-completion.ts`, `supabase/functions/nutrition-analysis/analysis.ts`
→ vérifié par `supabase/functions/_shared/day-completion.test.ts` (équivalence client ⇄ serveur),
`supabase/functions/nutrition-analysis/analysis.test.ts`

### 6.2 Le besoin calorique est celui d'une journée entière

La dépense qui sert à dire combien manger additionne le sport MOYEN des 28 derniers jours et la
digestion de l'objectif du jour, jamais le sport d'aujourd'hui ni ce qui est déjà mangé : un jour de
repos, l'app recommandait 200 kcal de moins que le bon chiffre. Une séance n'a qu'une estimation
(`estimateSessionCalories`) : celle que sa page affiche est celle que la moyenne additionne. La page en montrait
près de cinq fois moins que le besoin n'en comptait.
→ `src/lib/fitness/eat.ts` (`averageDailyEAT`, `estimateSessionCalories`), `src/hooks/useSanteFacts.ts`
→ vérifié par `eat.test.ts` (« averageDailyEAT », « ce qui s'affiche sur la séance »)

### 6.3 Un repas proposé d'un toucher est un repas entier, et il se montre

« Comme d'habitude » écrit au journal sans autre question : ce qu'il propose pèse au moins la moitié de ce repas
d'habitude, sinon on cherche le plat entier qui revient, sinon on ne propose rien. L'Accueil nomme les aliments avant
le toucher. Un condiment commun à des dîners tous différents passait pour le dîner, et la journée pour complète.
→ `src/lib/nutrition/habits.ts` (`computeHabitualMeals`), `src/components/home/ToNoteCard.tsx`
→ vérifié par `habits.test.ts` (« un condiment n'est pas un repas »), `home/ToNoteCard.test.tsx`

### 6.4 Une assiette s'estime, une étiquette se recopie, et les deux se relisent

Le viseur ne note jamais seul : tout ce qu'il reconnaît (photo, code-barres, étiquette, dictée) attend « Noter » dans une
seule liste, où chaque poids se corrige. Une étiquette nutritionnelle se lit, elle ne s'estime pas ; la colonne des kJ prise
pour des kcal est ramenée, et des valeurs impossibles sont refusées. Un code-barres compte quand il est lu deux fois de
suite. Un aliment garde ses valeurs pour 100 g : changer son poids change ses calories, jamais l'inverse.
→ `src/lib/nutrition/viewfinder.ts`, `supabase/functions/_shared/product-label.ts`, `src/hooks/useViewfinderCamera.ts`
→ vérifié par `viewfinder.test.ts`, `product-label.test.ts`, `MealViewfinder.test.tsx`, `useViewfinderCamera.test.tsx`

### 6.5 « Rien de noté » se dit après avoir entendu le serveur

L'appareil ne sait d'abord que ce qu'on y a noté. Un dîner noté sur l'iPhone manquait sur l'ordinateur, et l'Accueil le
réclamait le temps de le recevoir. Tant que le serveur n'a pas répondu depuis l'ouverture, il ne demande rien ; hors
connexion, l'appareil fait foi.
→ `src/hooks/useToNote.ts` → vérifié par `useToNote.test.tsx`

### 6.6 Une recette ne dit que ce que dit sa vidéo

Les étapes viennent du texte du post : aucune durée, température ni quantité ajoutée. Un post qui ne dit pas comment faire
donne une page sans étapes, qui le dit. Une réanalyse sans étapes n'efface pas celles de la page.
→ `supabase/functions/_shared/recipe-parser.ts`, `nutrition-engine.ts` (`sanitizeSteps`),
`src/components/fitness/notebook/RecipePage.tsx`
→ vérifié par `recipe-import.e2e.test.ts` (« rien d'inventé »), `RecipeNotebook.test.tsx`

---

## 7. Caméra de la séance

### 7.1 Elle ne s'allume que d'un toucher

Le joueur l'allume pour un exercice, un seul. Exercice changé, écran quitté, app en arrière-plan :
elle s'éteint, et ne se rallume jamais d'elle-même. Pendant le repos elle ne rend aucune image. Le
micro n'est jamais demandé.
→ `src/hooks/useBodyCamera.ts` (allumée tant que `wanted` est vrai, jamais autrement), `PilotView.tsx`
→ vérifié par `useBodyCamera.test.tsx`, `pilot/PilotCamera.test.tsx`

### 7.2 Aucune image ne quitte l'iPhone sans que le joueur l'ait demandé

Le compte se fait sur l'appareil, sans serveur ni tiers. Seul « Un autre exercice ? » envoie une image
à l'IA. `@mediapipe/tasks-vision` reste figée à 0.10.21 : ses versions 1.x envoient des statistiques
d'usage à Google, sans réglage pour le couper.
→ `src/lib/camera/poseDetector.ts` → vérifié par `poseDetector.test.ts`, `pilot/PilotCamera.test.tsx`

### 7.3 Un compte douteux se dit, il ne s'écrit pas

Un exercice qu'elle ne sait pas compter n'a pas de bouton. Trop lente pour compter juste, elle
s'arrête. Une série arrêtée bien avant ce qui était prévu attend « Série faite ». Les réglages se
changent en mesurant (`docs/architecture/camera-seance.md`), jamais à l'œil.
→ `src/lib/fitness/camera/`, `src/lib/camera/readSet.ts`
→ vérifié par `repCounter.test.ts` (dont deux séries filmées), `movements.test.ts`, `readSet.test.ts`

---

## 8. Pesées, scans et activité envoyés par l'iPhone

### 8.1 Une mesure n'entre qu'une fois, et ne passe jamais devant toi

L'iPhone renvoie les 7 derniers jours à chaque envoi. Seule entre une mesure plus récente que la
dernière traitée (`weigh_in_links.last_sample_at`) et que tout poids déjà enregistré ce jour-là. Un
poids corrigé ou supprimé dans l'app ne revient donc pas, et deux envois simultanés n'en ajoutent
qu'un. Une mesure illisible se dit, elle ne se devine pas : une autre unité que le kilo est refusée.
→ `supabase/functions/receive-weigh-in/` (`weighInsToAdd`, réservation avant écriture)
→ vérifié par `samples.test.ts`

### 8.2 Une adresse ne permet que d'ajouter

Un raccourci n'a pas de session : l'adresse appelée porte une clé, dont la base ne garde que
l'empreinte. Elle ne donne rien à lire. Une nouvelle adresse de pesée annule la précédente ; une adresse
de scan ou d'activité n'en éteint aucune, pour qu'un raccourci installé ne s'arrête jamais sans prévenir.
→ `src/lib/health/personalAddress.ts`, tables `weigh_in_links`, `scan_links` et `activity_links` (RLS : chacun les siennes)
→ vérifié par `personalAddress.test.ts`, `supabase/functions/_shared/edge.test.ts` et
  `scripts/document-deposit.test.mjs` (« un compte peut en avoir plusieurs »)

### 8.3 Le rappel de pesée suit ce que le calcul exige

L'app disait « une pesée par semaine suffit », et le calcul des calories refusait ce rythme. Se peser
quand « À noter » le demande doit toujours suffire à `computeAdaptiveTdee`.
→ `src/lib/home/toNote.ts` (`WEIGH_IN_EVERY_DAYS`) → vérifié par `toNote.test.ts`

### 8.4 Un envoi d'activité complète, il n'efface jamais

iOS ferme Santé quand l'iPhone est verrouillé : chaque envoi porte 3 jours, et rattrape ceux qui ont
manqué. Un champ vide laisse la valeur connue, le total de pas d'un jour ne redescend pas, et des pas non
groupés par jour sont refusés, jamais additionnés. La saisie à la main garde sa ligne et passe devant.
→ `supabase/functions/receive-activity/activity.ts` → vérifié par `activity.test.ts`

---

## 9. Corps

### 9.1 Ce qui n'est pas lu ne se chiffre pas

Une séance, un repas ou une prise pas encore lus (chargement, hors connexion) ne valent pas zéro : la ligne
attend, son compte reste vide, et la dépense ne s'affiche qu'une fois le profil, les séances du mois et l'objectif
lus. Un « 0 jour sur 7 » en orange pendant deux secondes accuse à tort. Même règle pour une mesure jamais prise :
« ? », jamais 0.
→ `src/hooks/useCorps.ts` (`null` n'est pas vide), `src/lib/fitness/sevenDays.ts`
→ vérifié par `components/corps/CorpsPage.test.tsx` (« quand on ne sait pas, on ne l'invente pas »)

### 9.2 Le calcul au mètre reçoit des centimètres

Les coefficients publiés de la méthode U.S. Navy sont faits pour des centimètres. Jusqu'au 29/12/2026 l'app
convertissait d'abord en pouces : 6 points de moins chez un homme, 20 chez une femme, sans rien qui le montre.
Une formule reprise d'une publication se vérifie contre un **second calcul indépendant**, jamais contre elle-même.
→ `src/lib/fitness/bodyFatMeasurements.ts`
→ vérifié par `bodyFatMeasurements.test.ts` (accord avec le calcul officiel de la Défense américaine)

### 9.3 Un chiffre ne disparaît pas parce qu'un jour a passé

Une fenêtre glissante lâche ses pesées une à une : à minuit, la troisième d'un groupe sortait des huit semaines et
« Ta balance dit que tu manges » s'éteignait pour trois semaines. La période part de la dernière semaine bien pesée,
jusqu'à trois mois en arrière, et la carte dit depuis quand.
→ `src/lib/fitness/bodyBoard.ts` (`intakeFromBalance`)
→ vérifié par `bodyBoard.test.ts` (« ne fait pas disparaître le chiffre du jour au lendemain »)

### 9.4 Un rapport du scanner ne se refuse jamais

Toute mesure déjà notée ce jour-là faisait écarter le PDF entier, donc chaque PDF du matin depuis que la balance
envoie ses pesées. Maintenant la journée se complète, et seul le poids du rapport cède la place à celui de la balance,
même si elle arrive après. Tous les chiffres restent dans « Mes scans ». Relire un PDF ne double rien et garde une
correction faite à la main.
→ `deposit_document_analysis` (migration `20270102130000_body_scans.sql`), `receive-weigh-in` (`weighInsToAdd`)
→ vérifié par `scripts/document-deposit.test.mjs`, sur un vrai Postgres, et par `samples.test.ts`

### 9.5 Un chiffre de scan se lit, il ne se devine pas

Un rapport Visbody est lu dans le texte du PDF, chaque chiffre à l'endroit où il est imprimé, sans IA : elle avait pris
un point de la courbe d'historique pour une mesure. Introuvable ou imprimé deux fois, un chiffre manque. Chacun
garde sa place dans la page, et se revoit dans le PDF. Son taux de gras reste dans « Mes scans » : le scanner et la
balance ne trouvent pas le même, la courbe sauterait d'un appareil à l'autre.
→ `supabase/functions/_shared/pdf-text.ts`, `visbody.ts`
→ vérifié par `visbody.test.ts`, sur un faux rapport (le dépôt est public : jamais un vrai)

---

## Comment ce document évolue

Une nouvelle règle n'arrive ici que si elle est **permanente** et **vérifiable**. Le récit du
chantier qui l'a produite, lui, va dans `MEMORY.md`. Si un invariant devient faux, on le corrige
ici — on ne le laisse jamais mentir.
