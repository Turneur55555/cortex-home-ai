import { useMemo, useState } from "react";
import { FolderCog, Loader2, Star, Utensils } from "lucide-react";
import { FullscreenSheet } from "@/components/shared/FormComponents";
import { useRecipes, useToggleRecipeFavorite } from "@/hooks/useRecipes";
import {
  useCollections,
  useCollectionRecipeIds,
  FAVORITES_COLLECTION_ID,
} from "@/hooks/useCollections";
import { RecipeDetailSheet } from "@/components/fitness/RecipeDetailSheet";
import { CollectionsListSheet } from "@/components/fitness/CollectionsListSheet";

/**
 * Module "Recettes" (liste) — chaque recette (importée ou manuelle) reste
 * accessible ici. Tap sur une carte -> RecipeDetailSheet (journal/modifier/
 * dupliquer/favori/supprimer). Filtrage par collection (chips, "Favoris" est
 * virtuel) + sélection multiple pour ajouter plusieurs recettes à la liste
 * de courses en une fois.
 */
export function RecipesListSheet({ date, onClose }: { date: string; onClose: () => void }) {
  const { data: recipes, isLoading } = useRecipes();
  const { data: collections } = useCollections();
  const toggleFavorite = useToggleRecipeFavorite();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [managingCollections, setManagingCollections] = useState(false);
  const [activeCollection, setActiveCollection] = useState<string | null>(null);
  const { data: collectionRecipeIds } = useCollectionRecipeIds(
    activeCollection && activeCollection !== FAVORITES_COLLECTION_ID ? activeCollection : null,
  );

  const filteredRecipes = useMemo(() => {
    const all = recipes ?? [];
    if (!activeCollection) return all;
    if (activeCollection === FAVORITES_COLLECTION_ID) return all.filter((r) => r.is_favorite);
    const ids = new Set(collectionRecipeIds ?? []);
    return all.filter((r) => ids.has(r.id));
  }, [recipes, activeCollection, collectionRecipeIds]);

  const count = filteredRecipes.length;

  return (
    <FullscreenSheet
      title="Mes recettes"
      subtitle={count > 0 ? `${count} recette${count > 1 ? "s" : ""}` : undefined}
      onClose={onClose}
      actions={
        <button
          type="button"
          onClick={() => setManagingCollections(true)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground"
          aria-label="Gérer les collections"
        >
          <FolderCog className="h-4 w-4" />
        </button>
      }
    >
      {/* ─── Filtre collections ──────────────────────────────────────────── */}
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveCollection(null)}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            activeCollection === null
              ? "bg-primary text-primary-foreground"
              : "border border-border text-muted-foreground"
          }`}
        >
          Toutes
        </button>
        <button
          type="button"
          onClick={() => setActiveCollection(FAVORITES_COLLECTION_ID)}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            activeCollection === FAVORITES_COLLECTION_ID
              ? "bg-primary text-primary-foreground"
              : "border border-border text-muted-foreground"
          }`}
        >
          Favoris
        </button>
        {(collections ?? []).map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setActiveCollection(c.id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              activeCollection === c.id
                ? "bg-primary text-primary-foreground"
                : "border border-border text-muted-foreground"
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {isLoading && (
        <div className="flex h-24 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      )}

      {!isLoading && count === 0 && (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center">
          <Utensils className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Aucune recette</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {activeCollection
              ? "Aucune recette dans cette collection pour l'instant."
              : "Importe une recette depuis Instagram pour la retrouver ici."}
          </p>
        </div>
      )}

      <ul className="space-y-2.5">
        {filteredRecipes.map((r) => (
          <li
            key={r.id}
            className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3"
          >
            <button
              type="button"
              onClick={() => setSelectedId(r.id)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-surface">
                {r.source_image_url ? (
                  <img
                    src={r.source_image_url}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                    <Utensils className="h-5 w-5" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{r.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {r.servings} portion{r.servings > 1 ? "s" : ""}
                  {r.per_serving_calories != null
                    ? ` · ${Math.round(r.per_serving_calories)} kcal/portion`
                    : ""}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => toggleFavorite.mutate({ id: r.id, isFavorite: !r.is_favorite })}
              aria-label={r.is_favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:scale-90"
            >
              <Star
                className={`h-4 w-4 ${r.is_favorite ? "fill-primary text-primary" : "text-muted-foreground"}`}
              />
            </button>
          </li>
        ))}
      </ul>

      {selectedId && (
        <RecipeDetailSheet recipeId={selectedId} date={date} onClose={() => setSelectedId(null)} />
      )}

      {managingCollections && (
        <CollectionsListSheet onClose={() => setManagingCollections(false)} />
      )}
    </FullscreenSheet>
  );
}
