import { Check, Ellipsis, Play, Star } from "lucide-react";
import { FoodItem } from "@/components/fitness/meals/FoodItem";
import { useToggleRecipeFavorite, type RecipeWithMacros } from "@/hooks/useRecipes";
import { recognizeFood } from "@/lib/nutrition/foodFamilies";
import {
  ingredientAmount,
  ingredientName,
  recipeSteps,
  recipeTime,
  recipeTitle,
} from "@/lib/nutrition/notebook";
import { cn } from "@/lib/utils";
import { RecipeDrawing } from "./RecipeDrawing";

const PAPER_BUTTON =
  "flex h-11 w-11 items-center justify-center rounded-full active:bg-[#251c0d]/10";
const PAPER_PILL =
  "inline-flex min-h-11 items-center gap-2 rounded-full bg-[#251c0d]/10 px-4 text-[13.5px] font-bold active:bg-[#251c0d]/20";
const whole = (value: number) => Math.round(value).toLocaleString("fr-FR");

/** Une recette, sur sa page : le plat, ses chiffres, ce qu'il faut, comment faire. */
export function RecipePage({
  recipe,
  eatenLately,
  onMenu,
  onEdit,
}: {
  recipe: RecipeWithMacros;
  /** Les noms courts de ce qu'il a mangé ces deux dernières semaines. */
  eatenLately: ReadonlySet<string>;
  onMenu: () => void;
  onEdit: () => void;
}) {
  const favorite = useToggleRecipeFavorite();
  const { perServingMacros: part, ingredients, servings, is_favorite: isFavorite } = recipe;
  const time = recipeTime(recipe);
  const steps = recipeSteps(recipe.instructions);
  const known = ingredients.filter(({ name }) => eatenLately.has(recognizeFood(name).label));

  return (
    <>
      {/* Seule la première ligne du titre laisse la place à l'étoile et au menu. */}
      <div className="float-right -mr-2.5 mb-[-14px] flex">
        <button
          type="button"
          aria-label={isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}
          aria-pressed={isFavorite}
          onClick={() => favorite.mutate({ id: recipe.id, isFavorite: !isFavorite })}
          className={PAPER_BUTTON}
        >
          <Star
            aria-hidden
            className="h-6 w-6 text-[#a87f10]"
            fill={isFavorite ? "#e8b92c" : "none"}
          />
        </button>
        <button
          type="button"
          aria-label="Modifier, variantes et plus"
          onClick={onMenu}
          className={cn(PAPER_BUTTON, "-ml-1.5")}
        >
          <Ellipsis aria-hidden className="h-6 w-6" />
        </button>
      </div>
      <h2 className="pt-2 font-card text-[33px] font-black leading-[0.96]">
        {recipeTitle(recipe.name)}
      </h2>

      <RecipeDrawing ingredients={ingredients} />

      <dl className="mt-1 flex justify-between gap-2 border-y-2 border-[#251c0d]/15 px-1 py-2 text-center">
        <Fact value={`${whole(part.protein)} g`} label="protéines" />
        <Fact value={whole(part.calories)} label={servings > 1 ? "kcal la part" : "kcal"} />
        {time && <Fact value={`${time.minutes} min`} label={time.what} />}
        <Fact value={servings.toLocaleString("fr-FR")} label={servings > 1 ? "parts" : "part"} />
      </dl>
      <p className="mt-1.5 text-center text-[12px] font-medium leading-snug text-[#251c0d]/70">
        Glucides {whole(part.carbs)} g, lipides {whole(part.fat)} g
        {recipe.per_serving_fiber ? `, fibres ${whole(recipe.per_serving_fiber)} g` : ""}
        {servings > 1 && ", par part"}
      </p>

      {ingredients.length > 0 && (
        <>
          <ul aria-label="Ingrédients" className="mt-3 grid grid-cols-2 gap-x-2.5 gap-y-1.5">
            {ingredients.map((ingredient) => (
              <li key={ingredient.id} className="flex min-h-9 items-center gap-1.5">
                <FoodItem drawing={recognizeFood(ingredient.name).family} size={25} />
                <span className="min-w-0 flex-1 text-[13px] font-semibold leading-[1.1]">
                  {ingredientName(ingredient.name)}
                  <span className="mt-0.5 block text-[11.5px] font-medium text-[#251c0d]/70">
                    {ingredientAmount(ingredient)}
                  </span>
                </span>
                {known.includes(ingredient) && (
                  <Check
                    aria-label="mangé récemment"
                    className="h-4 w-4 shrink-0 text-[#4f7a2f]"
                    strokeWidth={3.4}
                  />
                )}
              </li>
            ))}
          </ul>
          {known.length > 0 && (
            <p className="mt-2 text-[11.5px] font-medium text-[#251c0d]/70">
              Coché : mangé ces deux dernières semaines.
            </p>
          )}
        </>
      )}

      <Method steps={steps} recipe={recipe} />

      <div className="mt-4 flex flex-wrap gap-2">
        {recipe.source_url && (
          <a
            href={recipe.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className={PAPER_PILL}
          >
            <Play aria-hidden className="h-4 w-4" fill="currentColor" />
            Voir la vidéo
          </a>
        )}
        {steps.length === 0 && (
          <button type="button" onClick={onEdit} className={PAPER_PILL}>
            Écrire les étapes
          </button>
        )}
      </div>
    </>
  );
}

function Fact({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-[11.5px] font-semibold text-[#251c0d]/70">{label}</dt>
      <dd className="font-card text-[24px] font-black leading-[23px]">{value}</dd>
    </div>
  );
}

/** Les étapes ; à défaut le résumé de l'import ; à défaut, dire qu'il n'y en a pas. */
function Method({ steps, recipe }: { steps: readonly string[]; recipe: RecipeWithMacros }) {
  if (steps.length > 0) {
    return (
      <ol aria-label="Étapes" className="mt-4 space-y-2.5 text-[14.5px] leading-[1.32]">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-2.5">
            <span
              aria-hidden
              className="w-4 shrink-0 text-center font-card text-[25px] font-black leading-[21px] text-[#a87f10]"
            >
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <p className="mt-4 text-[14px] leading-[1.4]">
      {recipe.ai_summary ??
        `Pas d'étapes pour celle-ci${recipe.source_url ? ", elles sont dans la vidéo" : ""}.`}
    </p>
  );
}
