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
  `mesures`, `scans`, `complements`.
- **Mes scans** (`ScansSheet.tsx`, 02/01/2027) : toucher le corps ouvre les trois derniers rapports du scanner Visbody, côte à
  côte (l'essentiel, puis 28 chiffres de composition, 14 tours, 11 de posture). Toucher un chiffre montre la ligne du PDF.
  Table `body_scans`. Règles : `lib/fitness/bodyScans.ts`.
- **Faire le point** (`lib/fitness/checkIn.ts`) : le poids et les tours, une mesure à la fois, en une seule ligne.
- **Objectif et calories** : le prévu contre la balance (`lib/fitness/goalCap.ts`), le rythme, les macros.
- **Mes analyses** (`/documents`) : un PDF ou une photo, l'app range les chiffres. Un rapport Visbody se lit sans IA ; le
  reste passe par elle. Un document déjà lu peut se relire.
- **Réglages** (`/reglages`, derrière la roue) : pesées automatiques, scans par raccourci, synchronisation, sauvegarde, import et export,
  photo et nom, taille, compte, crédits, et Mes sagas.
- **Mes sagas** (`/sagas`) : livres, séries, films et jeux, chacun sur son chemin (fait, en cours, à suivre, annoncé). Recherche en ligne sans clé, une note, un avis, une photo, des idées de lecture par IA. Table `books` (`kind`, `saga_ref`), hors connexion, sans XP.
- Authentification Supabase
- Profil utilisateur avec pseudo

## Coach, « Trois cartes » (30/12/2026)
- **Trois séances à choisir** (`components/fitness/coach/`), depuis « Mes séances » : la durée, les muscles, la raison, et
  ce qu'en dit le coach. Toucher une carte la met en avant, « Je joue celle-là » la démarre, « Repioche » en montre
  d'autres. Tout vient de l'appareil. Règle : `lib/fitness/coachCards.ts`.
- **« Sur mesure »** : muscles, temps, lieu et matériel sur une feuille ; l'IA (`coach-workout`) choisit les exercices,
  l'historique donne les charges (`lib/fitness/engines/composeSession.ts`).
- **Supprimé, ne pas réintroduire** : les programmes multi-semaines à périodisation (linéaire /
  ondulatoire / bloc), l'aperçu de courbe d'intensité, et toute notion de **RPE / RIR**
  (voir `docs/INVARIANTS.md` §3.4). `periodization.ts`, `loadRecommendation.ts`, `usePrograms.ts` et
  `ProgramSheet` n'existent plus ; les tables `training_programs` / `program_weeks` sont droppées par
  `supabase/migrations/20260930090000_drop_seasons_and_dead_tables.sql`.

## Recettes, « Ton carnet » (30/12/2026)
- **Une recette par page** (`components/fitness/notebook/`), depuis les outils de Nutrition : le plat dessiné avec ses
  ingrédients, ses chiffres, ce qu'il faut (coché : mangé ces deux dernières semaines), les étapes. Quatre onglets (Plats,
  Rapide, Dessert, Sauces) et un sommaire, filtré par favoris ou collection. Règle : `lib/nutrition/notebook.ts`.
- **« Je l'ai faite »** la note au repas du moment, une part ou des quarts de part.
- **« … »** : modifier (les valeurs suivent les poids et les parts), variantes par IA, étiquettes et collections, provenance,
  réanalyser la vidéo, dupliquer, supprimer.
- **Importer** un lien Instagram (`recipe-import`) : ingrédients, valeurs, étapes, et la page s'ouvre.
- Tables : `recipes`, `recipe_ingredients`, `recipe_collections`, `recipe_collection_recipes`. Hors connexion, sauf
  importer, dupliquer, réanalyser et ranger dans une collection.

## V3 — Différenciation premium (juin 14)

### À venir (V3)
- Récap narratif IA mensuel. Import Apple Health : livré (fichier d'export Santé, `lib/health/importAppleHealth.ts`).
- **Pesées automatiques** (27/12/2026) : balance RENPHO → app Santé → raccourci iPhone → fonction serveur
  `receive-weigh-in` → `body_tracking`. Réglage dans Corps, roue, « Pesées automatiques » (`WeighInLinkCard.tsx`). Le raccourci envoie du
  JSON : `poids` et `date`, plus `graisse` et `date_graisse` si on veut la masse grasse, une mesure par ligne.
- **Scans par raccourci** (02/01/2027) : feuille de partage de l'iPhone → raccourci « Scan vers Icortex » → `receive-scan` →
  le PDF est gardé et rangé comme depuis l'app. Réglage dans Corps, roue, « Scans par raccourci » (`ScanLinkCard.tsx`), qui
  copie le texte à coller dans « Décrire un raccourci » (`lib/health/scanShortcut.ts`).
- **Pouls et pas automatiques** (02/01/2027) : app Santé → raccourci « Activité vers Icortex » à 9 h, 12 h, 14 h, 20 h et
  23 h 30 → `receive-activity` → `daily_activity`. Réglage dans Corps, roue, « Pouls et pas automatiques »
  (`ActivityLinkCard.tsx`), texte à coller dans `lib/health/activityShortcut.ts`.
- **Abandonnés** : comparaison communauté, périodisation adaptative, RPE, Saisons.
