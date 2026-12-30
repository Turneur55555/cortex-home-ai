import { useState } from "react";
import { Star } from "lucide-react";
import type { RecipeCollection } from "@/hooks/useCollections";
import type { RecipeWithMacros } from "@/hooks/useRecipes";
import { SECTIONS, recipeTitle, type NotebookPage } from "@/lib/nutrition/notebook";
import { cn } from "@/lib/utils";

const FAVORITES = "favoris";

/** Le sommaire : chaque recette, ses calories et ses protéines par part. Toucher une ligne ouvre sa page. */
export function NotebookIndex({
  pages,
  collections,
  members,
  onOpen,
}: {
  pages: readonly NotebookPage<RecipeWithMacros>[];
  collections: readonly RecipeCollection[];
  members: ReadonlyMap<string, readonly string[]>;
  onOpen: (id: string) => void;
}) {
  const [filter, setFilter] = useState<string | null>(null);
  // Une étiquette sans aucune recette n'a rien à montrer.
  const filters = [
    ...(pages.some(({ recipe }) => recipe.is_favorite) ? [{ id: FAVORITES, name: "Favoris" }] : []),
    ...collections.filter(({ id }) => members.get(id)?.length),
  ];
  const isShown = ({ id, is_favorite }: RecipeWithMacros) =>
    filter === null || (filter === FAVORITES ? is_favorite : !!members.get(filter)?.includes(id));
  const shown = pages.filter(({ recipe }) => isShown(recipe));

  if (pages.length === 0) {
    return (
      <>
        <h2 className="pt-2 font-card text-[33px] font-black leading-[0.96]">
          Ta première page est blanche
        </h2>
        <p className="mt-3 text-[15px] leading-[1.4]">
          Colle le lien d'une recette Instagram : ses ingrédients, ses valeurs et ses étapes
          s'écrivent ici.
        </p>
      </>
    );
  }
  return (
    <>
      <h2 className="pt-2 font-card text-[33px] font-black leading-[0.96]">Sommaire</h2>
      <p className="mt-1 text-[12.5px] font-medium text-[#251c0d]/70">
        Les calories et les protéines d'une part.
      </p>
      {filters.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {[{ id: null, name: "Toutes" }, ...filters].map(({ id, name }) => (
            <button
              key={name}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={cn(
                "min-h-10 rounded-full px-3.5 text-[13px] font-bold",
                filter === id ? "bg-[#251c0d] text-[#f8f2e4]" : "bg-[#251c0d]/10",
              )}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {SECTIONS.map(({ id: section, title }) => {
        const rows = shown.filter((page) => page.section === section);
        if (rows.length === 0) return null;
        return (
          <section key={section} aria-label={title} className="mt-4">
            <h3 className="font-card text-[22px] font-black leading-none text-[#8f6b0a]">
              {title}
            </h3>
            <ul className="mt-1">
              {rows.map(({ recipe }) => (
                <li key={recipe.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(recipe.id)}
                    className="flex min-h-11 w-full items-baseline gap-1.5 py-1.5 text-left text-[14.5px] leading-[1.2] active:opacity-60"
                  >
                    <span className="min-w-0 font-semibold">
                      {recipeTitle(recipe.name)}
                      {recipe.is_favorite && (
                        <Star
                          aria-label="favori"
                          className="ml-1 inline h-3.5 w-3.5 align-[-2px] text-[#a87f10]"
                          fill="#e8b92c"
                        />
                      )}
                    </span>
                    <span
                      aria-hidden
                      className="min-w-3 flex-1 border-b-2 border-dotted border-[#251c0d]/25"
                    />
                    <span className="shrink-0 text-[12px] font-medium text-[#251c0d]/70">
                      {Math.round(recipe.perServingMacros.calories)} kcal
                      <span className="sr-only">, </span>
                    </span>
                    <span className="w-10 shrink-0 text-right font-card text-[20px] font-black leading-none">
                      {Math.round(recipe.perServingMacros.protein)} g
                      <span className="sr-only"> de protéines</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}
