# Features existantes

> ⚠️ **Document partiellement daté (juin 2026).** Il n'a pas suivi l'évolution de l'app et ne doit
> pas être lu comme un inventaire à jour. Seule la section « Coach IA » ci-dessous a été corrigée le
> 30/09/2026, parce qu'elle décrivait des systèmes supprimés depuis (périodisation, RPE). Pour
> l'état réel du produit, lire le code et `MEMORY.md`.

## Séances
- **Arène** (`/seances`) : la séance du jour, le plan de la semaine, le Pilote. Musculation seulement depuis le
  29/12/2026 ; les cours (Lagree) se notent d'un toucher depuis l'Accueil.
- **La séance en cours, deux vues** : le Pilote (`components/fitness/pilot/`, une série à la fois) et le programme
  (`components/fitness/program/`, 30/12/2026, toute la séance : fait, en cours, à faire). Mêmes séries, mêmes écritures ;
  l'exercice en cours suit de l'une à l'autre. Règles : `lib/fitness/pilot.ts`, `lib/fitness/program.ts`.
- **Chroniques** (`/chroniques`, 29/12/2026) : une barre par semaine, la semaine choisie en entier (corps allumé,
  chiffres, jours, records), ou tout depuis le départ. Règles : `lib/fitness/weekBoard.ts`. Une séance passée s'ouvre
  par-dessus (`?seance=`). « Tous les exercices » ouvre la collection : une carte par exercice déjà fait
  (record, nombre de séances), les autres en gris ; la même sert à choisir un exercice en séance.
- **La fiche d'un exercice, « L'escalier »** (`components/fitness/ExerciseSheet.tsx`, 30/12/2026) : une marche par charge
  gagnée et la marque à battre ; le geste, les muscles et les séances en trois touches, l'avis du coach dans « … ».
  Règle : `lib/fitness/stairs.ts`.
- **Mes séances, « Ta main »** (`components/fitness/hand/`) : la semaine et les séances sauvegardées en cartes. Toucher
  lance, glisser sur un jour programme ; séance libre, coach, muscles d'un jour et repos au même endroit.
- **Progrès** (`/progression`), récupération par muscle, catalogue animé (`docs/architecture/exercise-library.md`).

## Nutrition
- **Le viseur** (`components/fitness/viewfinder/`, 30/12/2026) : une seule caméra pour un plat, un code-barres ou une
  étiquette, et la dictée dans la même liste. Remplace trois écrans (photo, dictée, code-barres). Règles :
  `lib/nutrition/viewfinder.ts`.
- **Le frigo** (`components/fitness/fridge/`) : ses aliments et ses plats, sans chercher.
- **Dans ton assiette** (`components/fitness/history/`, 30/12/2026) : trente jours de repas, d'où viennent les calories, et les
  journées à finir, qui se complètent sur place. Règles : `lib/nutrition/plate.ts`, `lib/nutrition/mealMonth.ts`.

## Corps

- **« Sur la balance »** (`/corps`, 29/12/2026) : le corps et ses mesures, l'année de poids, l'énergie, les sept derniers
  jours, compléments compris. Remplace Profil, Objectif, Mesures, Santé et Compléments, dont les adresses mènent ici.
  Règles : `lib/fitness/bodyBoard.ts`, `sevenDays.ts`. Un lien ouvre une feuille : `?ouvre=poids`, `point`, `objectif`,
  `mesures`, `complements`.
- **Faire le point** (`lib/fitness/checkIn.ts`) : le poids et les tours, une mesure à la fois, en une seule ligne.
- **Objectif et calories** : le prévu contre la balance (`lib/fitness/goalCap.ts`), le rythme, les macros.
- **Mes analyses** (`/documents`) : un PDF ou une photo, l'IA range les chiffres.
- **Réglages** (`/reglages`, derrière la roue) : pesées automatiques, synchronisation, sauvegarde, import et export,
  photo et nom, taille, compte, crédits, et Mes sagas.
- **Mes sagas** (`/sagas`) : livres, séries, films et jeux, chacun sur son chemin (fait, en cours, à suivre, annoncé). Recherche en ligne sans clé, une note, un avis, une photo, des idées de lecture par IA. Table `books` (`kind`, `saga_ref`), hors connexion, sans XP.
- Authentification Supabase
- Profil utilisateur avec pseudo

## Coach IA — Sensei (corrigé le 30/09/2026)
- Le Coach IA s'appelle **Sensei** et génère **une séance de musculation à la fois**, à partir d'un
  questionnaire — voir `CoachSheet.tsx` et `lib/fitness/engines/`.
- **Supprimé, ne pas réintroduire** : les programmes multi-semaines à périodisation (linéaire /
  ondulatoire / bloc), l'aperçu de courbe d'intensité, et toute notion de **RPE / RIR**
  (voir `docs/INVARIANTS.md` §3.4). `periodization.ts`, `loadRecommendation.ts`, `usePrograms.ts` et
  `ProgramSheet` n'existent plus ; les tables `training_programs` / `program_weeks` sont droppées par
  `supabase/migrations/20260930090000_drop_seasons_and_dead_tables.sql`.

## Nutrition V2 (juin 14)
- Recettes avec macros calculées depuis les ingrédients (champs *_per_100g de la table items)
- Planning de repas sur la semaine
- Génération de la liste de courses depuis le stock (besoins du planning moins le stock courant)
- MealPlanSheet, ouvert via le bouton « Planning de la semaine » dans l'onglet Nutrition
- Tables : recipes, recipe_ingredients, meal_plans (réutilise items et shopping_list)
- Domaine pur : lib/nutrition/recipes.ts, lib/nutrition/shoppingList.ts ; hooks/useRecipes.ts, hooks/useMealPlan.ts

## V3 — Différenciation premium (juin 14)

### Coach recovery-aware (vague 1, livré)
- Le Coach IA tient compte de la récupération musculaire : pastille de statut (fatigué / en récup / prêt) sur chaque groupe dans CoachSheet, avertissement « Encore fatigué : X (récup ~Yh) » et suggestion des muscles prêts.
- Le contexte de récupération est transmis à l'edge function `coach-workout`, dont le prompt évite les muscles fatigués (<48h) et allège les muscles en récupération. Testé en live : pectoraux fatigués → séance générée sans aucun exercice pectoraux.
- Correctif au passage : CoachSheet envoyait des noms de muscles capitalisés rejetés par l'edge (validation en minuscules) → la génération muscu était cassée ; désormais noms normalisés en minuscules + dédup + cardio.
- Domaine pur : lib/fitness/recoveryAdvice.ts (+ tests). UI : CoachSheet.tsx, SeancesTab.tsx (passe recoveryMap). Edge : supabase/functions/coach-workout (lecture de body.recovery, normalisation des muscles).

### À venir (V3)
- Récap narratif IA mensuel. Import Apple Health : livré (fichier d'export Santé, `lib/health/importAppleHealth.ts`).
- **Pesées automatiques** (27/12/2026) : balance RENPHO → app Santé → raccourci iPhone → fonction serveur
  `receive-weigh-in` → `body_tracking`. Réglage dans Corps, roue, « Pesées automatiques » (`WeighInLinkCard.tsx`). Le raccourci envoie du
  JSON : `poids` et `date`, plus `graisse` et `date_graisse` si on veut la masse grasse, une mesure par ligne.
- **Abandonnés** : comparaison communauté, périodisation adaptative, RPE, Saisons.
