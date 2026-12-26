import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Loader2, Search, X } from "lucide-react";
import { normalize } from "@/lib/fitness/exerciseCatalog";
import { groupBy } from "@/lib/groupBy";

export interface BrowserExercise {
  id: string;
  name: string;
  group: string;
  /** Autres noms sous lesquels on peut le chercher. */
  keywords?: readonly string[];
}

interface Props<T extends BrowserExercise> {
  items: T[];
  isLoading?: boolean;
  query: string;
  onQueryChange: (v: string) => void;
  searchPlaceholder?: string;
  /** Élément affiché à droite de la barre de recherche (ex: bouton scan caméra du Picker). */
  trailingSearchSlot?: React.ReactNode;
  /** Contenu affiché au-dessus de la liste groupée (ex: suggestions IA, récents, "créer un exercice"). */
  beforeListSlot?: React.ReactNode;
  /** Ordre d'affichage préféré des groupes ; les groupes non listés sont ajoutés à la suite. */
  groupOrder?: string[];
  /** Groupes mis en avant visuellement (ex: "Mes exercices"). */
  highlightGroups?: Set<string>;
  getPhoto?: (name: string) => string | null | undefined;
  /** Badges courts affichés sous le nom (groupe musculaire, équipement,
   *  polyarticulaire/isolation…) — voir lib/fitness/exerciseBadges. Absent
   *  ⇒ aucun badge (comportement inchangé pour les appelants existants). */
  badges?: (item: T) => string[];
  /** Tap principal sur la ligne — comportement injecté par l'écran appelant
   *  (sélection rapide dans le Picker, ouverture de la fiche dans le Catalogue). */
  onRowTap: (item: T) => void;
  /** Actions secondaires (menu "...") — toujours visibles, jamais en hover. */
  renderRowMenu?: (item: T) => React.ReactNode;
  emptyLabel?: string;
  /** Focus automatique du champ de recherche à l'ouverture (repli comportement Picker). */
  autoFocusSearch?: boolean;
}

/**
 * Rendu de liste d'exercices partagé entre ExerciseCatalogSheet et
 * ExercisePickerSheet : recherche, groupement, photo, tap principal +
 * menu d'actions secondaire. Toute évolution ici (tri, affichage, a11y)
 * bénéficie automatiquement aux deux écrans — c'est la seule source de
 * vérité pour "comment on affiche une liste d'exercices" dans l'app.
 */
export function ExerciseListBrowser<T extends BrowserExercise>({
  items,
  isLoading,
  query,
  onQueryChange,
  searchPlaceholder = "Rechercher un exercice…",
  trailingSearchSlot,
  beforeListSlot,
  groupOrder,
  highlightGroups,
  getPhoto,
  badges,
  onRowTap,
  renderRowMenu,
  emptyLabel,
  autoFocusSearch,
}: Props<T>) {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocusSearch) return;
    const t = setTimeout(() => searchInputRef.current?.focus(), 80);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const searchable = useMemo(
    () =>
      items.map((item) => ({
        item,
        text: normalize([item.name, item.group, ...(item.keywords ?? [])].join(" ")),
      })),
    [items],
  );
  // Tous les mots, dans n'importe quel ordre : « haltere curl » trouve « Curl incliné haltères ».
  const filtered = useMemo(() => {
    const words = normalize(query).split(" ");
    return searchable.filter(({ text }) => words.every((w) => text.includes(w))).map((s) => s.item);
  }, [searchable, query]);

  const byGroup = useMemo(() => groupBy(filtered, (e) => e.group), [filtered]);

  const orderedGroups = useMemo(() => {
    const preferred = (groupOrder ?? []).filter((g) => byGroup.has(g));
    const rest = [...byGroup.keys()].filter((g) => !preferred.includes(g));
    return [...preferred, ...rest];
  }, [byGroup, groupOrder]);

  const toggleGroup = (g: string) =>
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Recherche */}
      <div className="shrink-0 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex flex-1 items-center gap-2 rounded-2xl border border-border bg-surface px-4 py-3">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              ref={searchInputRef}
              type="search"
              inputMode="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            {query && (
              <button type="button" onClick={() => onQueryChange("")} aria-label="Effacer">
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
            )}
          </div>
          {trailingSearchSlot}
        </div>
      </div>

      {/* Liste groupée (le contenu additionnel défile avec le reste) */}
      <div className="flex-1 overflow-y-auto pb-8">
        {beforeListSlot}

        {isLoading && (
          <div className="flex h-32 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {!isLoading && orderedGroups.length === 0 && emptyLabel && (
          <p className="mt-8 text-center text-sm text-muted-foreground">{emptyLabel}</p>
        )}

        {orderedGroups.map((group) => {
          const exercises = byGroup.get(group) ?? [];
          const isCollapsed = collapsedGroups.has(group);
          const isHighlighted = highlightGroups?.has(group);

          return (
            <div key={group} className="mb-3">
              <button
                type="button"
                onClick={() => toggleGroup(group)}
                className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left transition-colors hover:bg-white/[0.04]"
              >
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                )}
                <span
                  className={`text-[11px] font-semibold uppercase tracking-wider ${
                    isHighlighted ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  {group}
                </span>
                <span className="rounded-full bg-white/5 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  {exercises.length}
                </span>
              </button>

              {!isCollapsed && (
                <ul className="space-y-0.5 pl-2">
                  {exercises.map((ex) => {
                    const photo = getPhoto?.(ex.name);
                    const menu = renderRowMenu?.(ex);
                    const chips = badges?.(ex) ?? [];
                    return (
                      <li key={ex.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onRowTap(ex)}
                          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-white/[0.04] active:bg-white/[0.07]"
                        >
                          {photo ? (
                            <img
                              src={photo}
                              alt=""
                              loading="lazy"
                              className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
                            />
                          ) : (
                            <div className="h-10 w-10 shrink-0 rounded-lg bg-white/5" />
                          )}
                          <span className="min-w-0 flex-1">
                            {/* Deux lignes : la fin du nom dit la prise ou la variante. */}
                            <span className="line-clamp-2 text-sm leading-[18px]">{ex.name}</span>
                            {chips.length > 0 && (
                              <span className="mt-0.5 flex flex-wrap gap-1">
                                {chips.slice(0, 2).map((c) => (
                                  <span
                                    key={c}
                                    className="rounded-full bg-white/5 px-1.5 py-0 text-[9px] font-medium text-muted-foreground"
                                  >
                                    {c}
                                  </span>
                                ))}
                              </span>
                            )}
                          </span>
                        </button>
                        {menu}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
