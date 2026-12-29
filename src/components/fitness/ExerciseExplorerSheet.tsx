import { useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Camera,
  Check,
  Loader2,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { CATALOG_GROUPS, EXERCISE_CATALOG, normalize } from "@/lib/fitness/exerciseCatalog";
import { MUSCLE_FAMILIES, familyOfExercise, type MuscleFamilyId } from "@/lib/fitness/chronicles";
import { defaultWorkoutName } from "@/lib/fitness/config";
import { buildDeck, deckCore, searchExercises, type DeckCard } from "@/lib/fitness/exerciseDeck";
import { findSimilarExercises } from "@/lib/fitness/exerciseSimilar";
import { exerciseThumbnail } from "@/lib/fitness/exerciseLibrary";
import { exerciseCandidates } from "@/lib/fitness/exerciseCandidates";
import { photoToBase64 } from "@/lib/image";
import { suggestExercises, type ExerciseSuggestion } from "@/services/exerciseSuggestion";
import { computePRs, type ExerciseStats } from "@/utils/fitness/exercise-stats";
import { toast } from "sonner";
import { Portal } from "@/components/Portal";
import { CardScreen, HeaderButton } from "@/components/fitness/cards/CardScreen";
import { GhostCard, PlayedCard } from "@/components/fitness/collection/ExerciseCards";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useFullExerciseCatalog,
  useAddExercise,
  useDeleteExercise,
  useUpdateExercise,
  usePromoteExercise,
  type DbCatalogRow,
} from "@/hooks/useExerciseCatalog";
import { useUserExercisePhotos } from "@/hooks/useUserExercisePhotos";
import {
  useActiveWorkout,
  useAddExerciseToActiveWorkout,
  useStartWorkoutFromTemplate,
  useTrainingHistory,
} from "@/hooks/use-fitness";
import { ExerciseActionsMenu, type ExerciseMenuAction } from "./ExerciseActionsMenu";
import { ExerciseSheet, type ExerciseSheetActions } from "./ExerciseSheet";
import { describeRecent, identityKey, type RecentExercise } from "@/lib/fitness/recentExercises";
import { cn } from "@/lib/utils";

export type { RecentExercise };

export type PickedExercise = {
  name: string;
  sets: string;
  reps: string;
  weight: string;
  /** Le temps de la dernière fois, pour un exercice au temps. */
  seconds?: string;
};

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

interface CatalogItem {
  id: string;
  name: string;
  group: string;
  keywords: readonly string[];
}

/** Cartes montrées avant « Voir tes autres cartes ». */
const FIRST_CARDS = 8;
/** Exercices jamais joués montrés d'abord, puis à chaque « Voir la suite ». */
const FIRST_GHOSTS = 9;
const MORE_GHOSTS = 30;
const RECENTS = 12;
const MENU_TRIGGER =
  "flex h-11 w-9 items-center justify-center rounded-full text-[#c3c3cf] active:bg-white/10";

const CLASSICS = new Map(EXERCISE_CATALOG.map((name, index) => [normalize(name), index]));

interface ExerciseExplorerSheetProps {
  /** "catalog" : tap principal ouvre la fiche. "picker" : tap principal
   *  sélectionne l'exercice immédiatement (onPick). Le reste de l'écran —
   *  recherche, liste, menu "..." — est strictement identique dans les
   *  deux modes : c'est le même écran, pas deux composants qui se
   *  ressemblent. */
  mode: "catalog" | "picker";
  onClose: () => void;
  /** Mode picker uniquement : sélection rapide (tap sur une ligne, un
   *  suggestion IA, un exercice récent, ou "créer x"). */
  onPick?: (picked: PickedExercise) => void;
  recentExercises?: RecentExercise[];
  initialQuery?: string;
  /** Historique/records déjà calculés (computePRs) pour la fiche — optionnels,
   *  la fiche dégrade gracieusement si absents (ses propres requêtes internes
   *  restent la source de vérité pour sessionCount/analysis). */
  stats?: ExerciseStats;
}

/**
 * LA COLLECTION (demande de Nathan, 29/12/2026) : tous les exercices, en cartes. Celles déjà jouées
 * portent le record ; les autres attendent en gris. Le même écran sert de catalogue (toucher ouvre la
 * fiche) et de sélecteur pendant une séance (toucher choisit). Voir ExerciseCatalogSheet et
 * ExercisePickerSheet, ses deux points d'entrée.
 */
export function ExerciseExplorerSheet({
  mode,
  onClose,
  onPick,
  recentExercises = [],
  initialQuery = "",
  stats,
}: ExerciseExplorerSheetProps) {
  const { data: catalog, isLoading: catalogLoading } = useFullExerciseCatalog();
  const { data: userPhotos } = useUserExercisePhotos();
  const addExercise = useAddExercise();
  const deleteExercise = useDeleteExercise();
  const updateExercise = useUpdateExercise();
  const promoteExercise = usePromoteExercise();
  const { data: activeWorkout } = useActiveWorkout();
  const addToActiveWorkout = useAddExerciseToActiveWorkout();
  const startFromTemplate = useStartWorkoutFromTemplate();

  const { data: workouts, isLoading: historyLoading } = useTrainingHistory();

  const [query, setQuery] = useState(initialQuery);
  const [searchOpen, setSearchOpen] = useState(mode === "picker" || initialQuery !== "");
  const [family, setFamily] = useState<MuscleFamilyId | null>(null);
  const [allCards, setAllCards] = useState(false);
  const [ghostCount, setGhostCount] = useState(FIRST_GHOSTS);
  const [addingName, setAddingName] = useState<string | null>(null);
  const [editingExercise, setEditingExercise] = useState<DbCatalogRow | null>(null);
  const [promotingName, setPromotingName] = useState<string | null>(null);
  const [openExercise, setOpenExercise] = useState<CatalogItem | null>(null);

  const [scanning, setScanning] = useState(false);
  const [suggestions, setSuggestions] = useState<ExerciseSuggestion[] | null>(null);
  const [detectedMachine, setDetectedMachine] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const items: CatalogItem[] = useMemo(
    () =>
      (catalog ?? []).map((r) => ({
        id: r.id,
        name: r.name,
        group: r.category ?? "",
        keywords: r.aliases ?? [],
      })),
    [catalog],
  );

  const isCustom = (id: string) => id.startsWith("custom__");
  const findRow = (id: string): DbCatalogRow | undefined => catalog?.find((r) => r.id === id);

  // Étape 4.5 — identité en priorité : l'id du catalogue EST déjà
  // l'exercise_reference_id (la liste `items` vient directement de
  // `exercise_reference`), sauf pour les entrées
  // "custom__" (résultat de recherche libre sans correspondance catalogue
  // encore créée) où l'on reste sur le filet de compatibilité par nom.
  // Étape 4.6 : clé d'identité partagée (photos + PR/historique) — l'id du
  // catalogue EST l'exercise_reference_id pour une entrée normale, sauf
  // préfixe "custom__" (résultat de recherche libre sans correspondance
  // catalogue encore créée), où l'on reste sur le filet de compatibilité nom.
  const keyForCatalogItem = (name: string, id?: string) =>
    id && !isCustom(id) ? identityKey({ name, exercise_reference_id: id }) : identityKey({ name });

  const getPhoto = (name: string, id?: string) =>
    exerciseThumbnail(name, userPhotos?.get(keyForCatalogItem(name, id)));

  const deck = useMemo(() => buildDeck(workouts ?? []), [workouts]);
  const core = useMemo(() => deckCore(deck), [deck]);
  const ownStats = useMemo(() => stats ?? computePRs(workouts ?? []), [stats, workouts]);

  /** L'exercice du catalogue derrière chaque carte ; hors catalogue, un exercice personnel. */
  const cards = useMemo(() => {
    const byId = new Map(items.map((item) => [`id:${item.id}`, item]));
    const byName = new Map(items.map((item) => [normalize(item.name), item]));
    return deck.map((card) => ({
      card,
      item: byId.get(card.key) ??
        byName.get(normalize(card.name)) ?? {
          id: `custom__${card.name}`,
          name: card.name,
          group: "Mes exercices",
          keywords: [],
        },
    }));
  }, [deck, items]);

  /** Jamais joués : les siens d'abord, puis les classiques de la salle, puis tout le reste. */
  const ghosts = useMemo(() => {
    const played = new Set(cards.flatMap(({ card, item }) => [item.id, normalize(card.name)]));
    const owned = new Set((catalog ?? []).filter((row) => row.owned).map((row) => row.id));
    const rank = (item: CatalogItem) =>
      owned.has(item.id) ? -1 : (CLASSICS.get(normalize(item.name)) ?? CLASSICS.size);
    return items
      .filter((item) => !played.has(item.id) && !played.has(normalize(item.name)))
      .map((item) => ({ ...item, family: familyOfExercise(item.name), rank: rank(item) }))
      .sort((a, b) => a.rank - b.rank);
  }, [cards, items, catalog]);

  const normQuery = normalize(query);
  const shownCards = useMemo(() => {
    const kept = cards.filter(({ card }) => family === null || card.family === family);
    if (!normQuery) return kept;
    const found = new Set(
      searchExercises(
        kept.map(({ item }) => item),
        query,
      ),
    );
    return kept.filter(({ item }) => found.has(item));
  }, [cards, family, query, normQuery]);
  const shownGhosts = useMemo(() => {
    const kept = ghosts.filter((item) => family === null || item.family === family);
    return normQuery ? searchExercises(kept, query) : kept;
  }, [ghosts, family, query, normQuery]);
  const visibleCards = allCards || normQuery ? shownCards : shownCards.slice(0, FIRST_CARDS);
  const hiddenCards = shownCards.length - visibleCards.length;

  // Ceux de la séance en cours n'ont encore rien de noté : ils n'apprennent rien ici.
  const recents =
    normQuery || family
      ? []
      : recentExercises.filter((recent) => describeRecent(recent) !== "").slice(0, RECENTS);
  const canCreate =
    normQuery !== "" &&
    ![...items, ...recentExercises].some(({ name }) => normalize(name) === normQuery);
  const isLoading = catalogLoading || historyLoading;

  // ── Gestion du catalogue (identique dans les deux modes) ───────────────────

  const handleAdd = async (name: string, category: string) => {
    if (!name) return;
    try {
      await addExercise.mutateAsync({ name, category });
      toast.success(`"${name}" ajouté`);
      setAddingName(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur lors de l'ajout");
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (isCustom(id)) {
      toast.error("Exercice hors catalogue — supprime-le depuis tes séances.");
      return;
    }
    // CTX-06 : le catalogue partagé est en lecture seule ; seuls les
    // exercices créés par l'utilisateur (`owned`) sont supprimables.
    if (!findRow(id)?.owned) {
      toast.error("Exercice du catalogue partagé — il ne peut pas être supprimé.");
      return;
    }
    try {
      await deleteExercise.mutateAsync(id);
      setOpenExercise(null);
      toast.success(`"${name}" supprimé`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    }
  };

  const handleEditSave = async (name: string, category: string) => {
    if (!editingExercise || !name) return;
    try {
      await updateExercise.mutateAsync({ id: editingExercise.id, name, category });
      setOpenExercise((open) => open && { ...open, name, group: category });
      toast.success("Exercice modifié");
      setEditingExercise(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    }
  };

  const handlePromote = async (name: string, category: string) => {
    try {
      await promoteExercise.mutateAsync({ name, category });
      toast.success(`"${name}" ajouté au catalogue`);
      setPromotingName(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    }
  };

  // ── "Utiliser" l'exercice — comportement contextuel ────────────────────────
  // Catalogue : mutation directe (démarre une vraie séance / alimente la
  // séance active en base). Picker : alias du tap principal — délègue
  // toujours à `onPick`, jamais de mutation directe, pour rester cohérent
  // avec ce que l'écran appelant fait réellement de la sélection (ajout à
  // un formulaire pas encore sauvegardé, séance active, séance passée
  // éditée...). Le libellé s'adapte au contexte (séance active ou non),
  // mais l'action sous-jacente en mode picker reste toujours "sélectionner".
  const handleStartSession = async (name: string) => {
    try {
      await startFromTemplate.mutateAsync({
        name: defaultWorkoutName(),
        gym_location: null,
        exercises: [{ name }],
      });
      onClose();
    } catch {
      // erreur déjà notifiée par le hook (toast.error)
    }
  };

  const handleAddToActive = async (name: string) => {
    if (!activeWorkout) return;
    try {
      await addToActiveWorkout.mutateAsync({ workoutId: activeWorkout.id, name });
      toast.success(`"${name}" ajouté à la séance en cours`);
      onClose();
    } catch {
      // erreur déjà notifiée par le hook (toast.error)
    }
  };

  const handlePrimaryUseAction = (name: string, recent?: RecentExercise) => {
    if (mode === "picker") {
      onPick?.({
        name,
        sets: recent?.lastSets != null ? String(recent.lastSets) : "",
        reps: recent?.lastReps != null ? String(recent.lastReps) : "",
        seconds: recent?.lastSeconds ? String(recent.lastSeconds) : undefined,
        weight: recent?.lastWeight != null ? String(recent.lastWeight) : "",
      });
      return;
    }
    if (activeWorkout) handleAddToActive(name);
    else handleStartSession(name);
  };

  const recentOf = (name: string) =>
    recentExercises.find((recent) => normalize(recent.name) === normalize(name));

  const handleTap = (ex: CatalogItem) => {
    if (mode === "picker") handlePrimaryUseAction(ex.name, recentOf(ex.name));
    else setOpenExercise(ex);
  };

  const handleSuggestion = (name: string) => {
    const item = items.find((i) => normalize(i.name) === normalize(name));
    if (mode === "catalog" && item) setOpenExercise(item);
    else handlePrimaryUseAction(name, recentOf(name));
  };

  // ── Menu "..." — identique dans les deux modes, actions activées/désactivées
  //    selon le contexte (séance active, exercice custom ou officiel). ───────

  const buildMenuActions = (ex: CatalogItem): ExerciseMenuAction[] => {
    const row = findRow(ex.id);
    const custom = isCustom(ex.id);
    const actions: ExerciseMenuAction[] = [
      {
        key: "open",
        label: "Voir la fiche",
        icon: <BookOpen className="h-4 w-4" />,
        onClick: () => setOpenExercise(ex),
      },
    ];
    if (activeWorkout) {
      actions.push({
        key: "add-active",
        label: "Ajouter à la séance en cours",
        icon: <Plus className="h-4 w-4" />,
        onClick: () => handlePrimaryUseAction(ex.name),
      });
    } else {
      actions.push({
        key: "start",
        label: "Démarrer une séance avec cet exercice",
        icon: <Zap className="h-4 w-4" />,
        onClick: () => handlePrimaryUseAction(ex.name),
      });
    }
    if (custom) {
      actions.push({
        key: "promote",
        label: "Ajouter au catalogue",
        icon: <Star className="h-4 w-4" />,
        onClick: () => setPromotingName(ex.name),
      });
    } else if (row?.owned) {
      // CTX-06 : « Modifier » / « Supprimer » ne sont proposés que pour les
      // exercices du catalogue PERSONNEL. Les entrées du catalogue partagé
      // sont en lecture seule — les afficher mènerait à une erreur RLS.
      actions.push(
        {
          key: "edit",
          label: "Modifier",
          icon: <Pencil className="h-4 w-4" />,
          onClick: () => setEditingExercise(row),
        },
        {
          key: "delete",
          label: "Supprimer",
          icon: <Trash2 className="h-4 w-4" />,
          onClick: () => handleDelete(ex.id, ex.name),
          destructive: true,
        },
      );
    }
    return actions;
  };

  const analysisActionsFor = (ex: CatalogItem): ExerciseSheetActions => {
    const custom = isCustom(ex.id);
    const row = findRow(ex.id);
    return {
      onStartSession: !activeWorkout ? () => handlePrimaryUseAction(ex.name) : undefined,
      onAddToActiveWorkout: activeWorkout ? () => handlePrimaryUseAction(ex.name) : undefined,
      // CTX-06 : édition/suppression réservées au catalogue personnel.
      onEdit: !custom && row?.owned ? () => setEditingExercise(row) : undefined,
      onDelete: !custom && row?.owned ? () => handleDelete(ex.id, ex.name) : undefined,
      onPromote: custom ? () => setPromotingName(ex.name) : undefined,
    };
  };

  const similarFor = (ex: CatalogItem) =>
    findSimilarExercises(
      { name: ex.name, group: ex.group },
      items.map((i) => ({ name: i.name, group: i.group })),
    );

  // ── Scan caméra IA ─────────────────────────────────────────────────────────

  const handleScanClick = () => {
    if (scanning) return;
    fileRef.current?.click();
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("Image trop volumineuse (max 8 Mo).");
      return;
    }
    setScanning(true);
    setSuggestions(null);
    setDetectedMachine(null);
    try {
      const { suggestions: found, machine } = await suggestExercises(
        await photoToBase64(file),
        exerciseCandidates(
          catalog ?? [],
          recentExercises.map((r) => r.name),
        ),
      );
      if (found.length === 0) {
        toast.error("Aucune correspondance trouvée.");
        return;
      }
      setSuggestions(found);
      setDetectedMachine(machine);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors du scan.");
    } finally {
      setScanning(false);
    }
  };

  const menuOf = (ex: CatalogItem) => (
    <ExerciseActionsMenu
      title={ex.name}
      actions={buildMenuActions(ex)}
      triggerClassName={MENU_TRIGGER}
    />
  );
  const chooseFamily = (next: MuscleFamilyId | null) => {
    setFamily(next);
    setAllCards(false);
    setGhostCount(FIRST_GHOSTS);
  };

  return (
    <CardScreen
      title="Exercices"
      onClose={onClose}
      className="z-[60]"
      actions={
        <>
          <HeaderButton label="Scanner une machine" onClick={handleScanClick} disabled={scanning}>
            {scanning ? (
              <Loader2 aria-hidden className="h-5 w-5 animate-spin" />
            ) : (
              <Camera aria-hidden className="h-5 w-5" />
            )}
          </HeaderButton>
          <HeaderButton
            label="Rechercher"
            pressed={searchOpen}
            onClick={() => {
              if (searchOpen) setQuery("");
              setSearchOpen(!searchOpen);
            }}
          >
            {searchOpen ? (
              <X aria-hidden className="h-5 w-5" />
            ) : (
              <Search aria-hidden className="h-5 w-5" />
            )}
          </HeaderButton>
        </>
      }
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFile}
      />

      {searchOpen && (
        <div className="mt-3 flex h-12 items-center gap-2.5 rounded-2xl bg-white/[0.09] px-3.5">
          <Search aria-hidden className="h-[18px] w-[18px] shrink-0 text-[#a3a3b3]" />
          <input
            type="search"
            inputMode="search"
            aria-label="Rechercher un exercice"
            autoFocus={mode === "catalog"}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              // On cherche dans tout le catalogue, pas dans le muscle resté choisi.
              if (family) chooseFamily(null);
            }}
            placeholder="Développé, dos, haltère…"
            className="min-w-0 flex-1 bg-transparent text-base font-medium outline-none placeholder:text-[#a3a3b3] [&::-webkit-search-cancel-button]:hidden"
          />
        </div>
      )}

      {suggestions && suggestions.length > 0 && (
        <section className="mt-4 rounded-3xl border border-primary-glow/40 bg-[#17140c] p-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-[15px] font-bold leading-snug">
              {detectedMachine ?? "Voici ce que je reconnais"}
            </h2>
            <button
              type="button"
              onClick={() => {
                setSuggestions(null);
                setDetectedMachine(null);
              }}
              className="-my-2 min-h-11 shrink-0 text-[13px] font-semibold text-[#c3c3cf]"
            >
              Masquer
            </button>
          </div>
          <ul>
            {suggestions.map((s) => (
              <li key={s.name} className="border-t border-white/[0.09]">
                <button
                  type="button"
                  onClick={() => handleSuggestion(s.name)}
                  className="flex min-h-[56px] w-full items-center gap-3 py-2 text-left active:opacity-70"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold leading-snug">{s.name}</span>
                    <span className="block text-[12.5px] leading-snug text-[#a3a3b3]">
                      {s.reason || s.group}
                    </span>
                  </span>
                  <span className="font-card text-[22px] font-extrabold text-primary-glow">
                    {Math.round(s.confidence * 100)} %
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {isLoading ? (
        <Skeleton className="mt-5 h-[520px] w-full rounded-3xl" aria-busy="true" />
      ) : (
        <>
          {mode === "catalog" && !normQuery && deck.length > 0 && (
            <DeckHeadline deck={deck} core={core} />
          )}

          <div
            role="group"
            aria-label="Muscle"
            className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]"
          >
            <FamilyPill
              active={family === null}
              count={deck.length}
              onChoose={() => chooseFamily(null)}
            >
              Tous
            </FamilyPill>
            {MUSCLE_FAMILIES.map(({ id, name }) => (
              <FamilyPill
                key={id}
                active={family === id}
                count={deck.filter((card) => card.family === id).length}
                onChoose={() => chooseFamily(id)}
              >
                {name}
              </FamilyPill>
            ))}
          </div>

          {recents.length > 0 && (
            <section className="mt-5">
              <h2 className="text-[19px] font-extrabold tracking-tight">Les derniers faits</h2>
              <ul className="-mx-5 mt-2.5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
                {recents.map((recent) => (
                  <li key={recent.name} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePrimaryUseAction(recent.name, recent)}
                      className="flex h-[74px] w-[150px] flex-col justify-between rounded-2xl bg-white/[0.08] p-3 text-left active:bg-white/[0.14]"
                    >
                      <span className="line-clamp-2 text-[13px] font-semibold leading-[1.2]">
                        {recent.name}
                      </span>
                      <span className="truncate text-[12px] text-[#a3a3b3]">
                        {describeRecent(recent)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {canCreate && (
            <button
              type="button"
              onClick={() =>
                mode === "picker"
                  ? handlePrimaryUseAction(query.trim())
                  : setAddingName(query.trim())
              }
              className={cn(SOFT_BUTTON, "mt-4 w-full gap-2")}
            >
              <Plus aria-hidden className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate">Créer « {query.trim()} »</span>
            </button>
          )}

          {visibleCards.length > 0 && (
            <ul className="mt-4 grid grid-cols-2 gap-[13px]">
              {visibleCards.map(({ card, item }) => (
                <PlayedCard
                  key={card.key}
                  card={card}
                  bright={isTopCard(deck, card)}
                  photo={getPhoto(item.name, item.id)}
                  menu={menuOf(item)}
                  onOpen={() => handleTap(item)}
                />
              ))}
            </ul>
          )}
          {hiddenCards > 0 && (
            <button
              type="button"
              onClick={() => setAllCards(true)}
              className={cn(SOFT_BUTTON, "mt-3.5 w-full")}
            >
              {hiddenCards === 1 ? "Voir ton autre carte" : `Voir tes ${hiddenCards} autres cartes`}
            </button>
          )}

          {shownGhosts.length > 0 && (
            <section className="mt-7">
              <h2 className="text-[19px] font-extrabold tracking-tight">Jamais joués</h2>
              <p className={`mt-0.5 ${SOFT_TEXT}`}>Une série suffit pour gagner la carte.</p>
              <ul className="mt-3 grid grid-cols-3 gap-x-2.5 gap-y-3.5">
                {shownGhosts.slice(0, ghostCount).map((item) => (
                  <GhostCard
                    key={item.id}
                    name={item.name}
                    photo={getPhoto(item.name, item.id)}
                    menu={menuOf(item)}
                    onOpen={() => handleTap(item)}
                  />
                ))}
              </ul>
              {shownGhosts.length > ghostCount && (
                <button
                  type="button"
                  onClick={() => setGhostCount(ghostCount + MORE_GHOSTS)}
                  className={cn(SOFT_BUTTON, "mt-4 w-full")}
                >
                  Voir la suite, encore {(shownGhosts.length - ghostCount).toLocaleString("fr-FR")}
                </button>
              )}
            </section>
          )}

          {shownCards.length === 0 && shownGhosts.length === 0 && (
            <p className={`mt-10 text-center ${SOFT_TEXT}`}>
              {normQuery
                ? "Aucun exercice ne porte ce nom."
                : "Les exercices s'afficheront ici dès que tu auras du réseau."}
            </p>
          )}

          {!normQuery && (
            <button
              type="button"
              onClick={() => setAddingName("")}
              className={cn(SOFT_BUTTON, "mt-7 w-full gap-2")}
            >
              <Plus aria-hidden className="h-[18px] w-[18px]" />
              Ajouter un exercice à moi
            </button>
          )}
        </>
      )}

      {/* Fiche d'analyse — page de référence de l'exercice, dans les deux modes */}
      {openExercise && (
        <ExerciseSheet
          exerciseName={openExercise.name}
          exerciseKey={keyForCatalogItem(openExercise.name, openExercise.id)}
          stats={ownStats}
          imageUrl={getPhoto(openExercise.name, openExercise.id)}
          onClose={() => setOpenExercise(null)}
          actions={analysisActionsFor(openExercise)}
          similarExercises={similarFor(openExercise)}
          onSelectSimilar={(name) => {
            const found = items.find((i) => normalize(i.name) === normalize(name));
            if (found) setOpenExercise(found);
          }}
        />
      )}

      {editingExercise && (
        <ExerciseFormSheet
          title="Modifier l'exercice"
          confirmLabel="Sauvegarder"
          renamable
          initialName={editingExercise.name}
          initialGroup={editingExercise.category ?? ""}
          pending={updateExercise.isPending}
          onCancel={() => setEditingExercise(null)}
          onConfirm={handleEditSave}
        />
      )}

      {promotingName != null && (
        <ExerciseFormSheet
          title={`Ajouter "${promotingName}" au catalogue`}
          confirmLabel="Ajouter"
          initialName={promotingName}
          initialGroup={CATALOG_GROUPS[0]}
          pending={promoteExercise.isPending}
          onCancel={() => setPromotingName(null)}
          onConfirm={handlePromote}
        />
      )}

      {addingName != null && (
        <ExerciseFormSheet
          title="Nouvel exercice"
          confirmLabel="Ajouter"
          renamable
          initialName={addingName}
          initialGroup={CATALOG_GROUPS[0]}
          pending={addExercise.isPending}
          onCancel={() => setAddingName(null)}
          onConfirm={handleAdd}
        />
      )}
    </CardScreen>
  );
}

const isTopCard = (deck: readonly DeckCard[], card: DeckCard) => deck.indexOf(card) < 3;

/** « 24 exercices font 84 % de ton entraînement », ou le nombre de cartes tant qu'il y en a peu. */
function DeckHeadline({
  deck,
  core,
}: {
  deck: readonly DeckCard[];
  core: ReturnType<typeof deckCore>;
}) {
  const count = core?.count ?? deck.length;
  return (
    <div className="mt-3 flex items-center gap-3.5">
      <span className="gold-text shrink-0 font-card text-[92px] font-extrabold leading-[0.95]">
        {count}
      </span>
      <p className="text-[18px] font-semibold leading-[1.35] text-[#c3c3cf]">
        {core ? (
          <>
            exercices font <b className="whitespace-nowrap text-foreground">{core.percent} %</b> de
            ton entraînement
          </>
        ) : count === 1 ? (
          "carte gagnée"
        ) : (
          "cartes gagnées"
        )}
      </p>
    </div>
  );
}

function FamilyPill({
  active,
  count,
  onChoose,
  children,
}: {
  active: boolean;
  count: number;
  onChoose: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onChoose}
      className={cn(
        "flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-bold",
        active
          ? "bg-[linear-gradient(100deg,var(--primary),var(--primary-glow))] text-[#191204]"
          : "bg-white/[0.08] text-[#c3c3cf]",
      )}
    >
      {children}
      <span className="font-card text-[16px] font-extrabold opacity-75">{count}</span>
    </button>
  );
}

/** Choix du groupe musculaire d'un exercice. */
function GroupPicker({ value, onChange }: { value: string; onChange: (group: string) => void }) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-1.5">
      {CATALOG_GROUPS.map((g) => (
        <button
          key={g}
          type="button"
          onClick={() => onChange(g)}
          aria-pressed={value === g}
          className={cn(
            "min-h-11 rounded-2xl px-2 text-[13px] font-semibold",
            value === g ? "bg-primary-glow text-[#191204]" : "bg-white/[0.07] text-[#c3c3cf]",
          )}
        >
          {g}
        </button>
      ))}
    </div>
  );
}

/** Petite feuille au-dessus du catalogue et de la fiche : modifier un exercice, ou l'ajouter au sien. */
function ExerciseFormSheet({
  title,
  confirmLabel,
  initialName,
  initialGroup,
  renamable = false,
  pending,
  onCancel,
  onConfirm,
}: {
  title: string;
  confirmLabel: string;
  initialName: string;
  initialGroup: string;
  renamable?: boolean;
  pending: boolean;
  onCancel: () => void;
  onConfirm: (name: string, group: string) => void;
}) {
  const [name, setName] = useState(initialName);
  const [group, setGroup] = useState(initialGroup);
  const Icon = pending ? Loader2 : renamable ? Check : Plus;
  return (
    <Portal>
      <div
        className="fixed inset-0 z-[70] flex items-end justify-center"
        onClick={(e) => {
          e.stopPropagation();
          onCancel();
        }}
      >
        <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
        <div
          className="relative w-full max-w-[430px] rounded-t-3xl border-t border-white/[0.12] bg-[#121118] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom)+var(--keyboard-inset,0px))] shadow-elevated"
          onClick={(e) => e.stopPropagation()}
        >
          <h2 className="mb-4 font-card text-[30px] font-extrabold leading-none">{title}</h2>
          {renamable && (
            <input
              autoFocus
              type="text"
              aria-label="Nom de l'exercice"
              placeholder="Son nom"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onConfirm(name.trim(), group)}
              className="mb-3 h-12 w-full rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 text-base font-semibold outline-none placeholder:font-normal placeholder:text-[#8f8f9e] focus:border-primary/60"
            />
          )}
          <GroupPicker value={group} onChange={setGroup} />
          <div className="flex gap-2">
            <button type="button" onClick={onCancel} className={cn(SOFT_BUTTON, "flex-1")}>
              Annuler
            </button>
            <button
              type="button"
              onClick={() => onConfirm(name.trim(), group)}
              disabled={!name.trim() || pending}
              className={cn(MAIN_BUTTON, "flex-1 gap-1.5")}
            >
              <Icon className={`h-4 w-4 ${pending ? "animate-spin" : ""}`} />
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
