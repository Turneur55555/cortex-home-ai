import { Loader2 } from "lucide-react";
import { DragSheet } from "@/components/shared/DragSheet";
import { CARD_SURFACE, MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useReanalyzeRecipe, useUpdateRecipe, type RecipeWithMacros } from "@/hooks/useRecipes";
import { recipeSteps, recipeTitle } from "@/lib/nutrition/notebook";
import {
  confidenceLabel,
  type ImportedRecipe,
  type RecipeSourceKind,
} from "@/lib/nutrition/recipeImport";
import { cn } from "@/lib/utils";

/** Réanalyser la vidéo : l'app relit le lien, montre ce qu'elle trouve, et ne remplace rien sans accord. */
export function ReanalysisSheet({
  open,
  recipe,
  onClose,
}: {
  open: boolean;
  recipe: RecipeWithMacros;
  onClose: () => void;
}) {
  return (
    <DragSheet open={open} title="Réanalyser la vidéo" onClose={onClose}>
      <Reanalysis recipe={recipe} onDone={onClose} />
    </DragSheet>
  );
}

function Reanalysis({ recipe, onDone }: { recipe: RecipeWithMacros; onDone: () => void }) {
  const { mutate: analyze, data: fresh, isPending } = useReanalyzeRecipe();
  const update = useUpdateRecipe();

  if (!fresh) {
    return (
      <>
        <p className="text-[15px] leading-snug">
          L'app relit la vidéo et refait la fiche. Tu compares les deux avant de remplacer quoi que
          ce soit.
        </p>
        <button
          type="button"
          disabled={isPending}
          onClick={() =>
            analyze({
              recipeId: recipe.id,
              sourceKind: recipe.source_kind as RecipeSourceKind,
              sourceUrl: recipe.source_url!,
            })
          }
          className={cn(MAIN_BUTTON, "mt-4 h-[56px] w-full gap-2 text-[16px]")}
        >
          {isPending && <Loader2 aria-hidden className="h-5 w-5 animate-spin" />}
          {isPending ? "Je regarde la vidéo…" : "Réanalyser"}
        </button>
      </>
    );
  }

  const apply = () =>
    update.mutate(
      {
        id: recipe.id,
        name: fresh.title,
        servings: fresh.servings,
        per_serving_calories: fresh.perServing.calories,
        per_serving_proteins: fresh.perServing.proteins,
        per_serving_carbs: fresh.perServing.carbs,
        per_serving_fats: fresh.perServing.fats,
        per_serving_fiber: fresh.perServing.fiber,
        tags: fresh.tags,
        ai_summary: fresh.aiSummary,
        // Une analyse qui n'a pas trouvé d'étapes n'efface pas celles de la page.
        instructions: fresh.instructions ?? recipe.instructions,
        prep_minutes: fresh.prepMinutes,
        cook_minutes: fresh.cookMinutes,
        ingredients: fresh.ingredients,
      },
      { onSuccess: onDone },
    );

  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <Version
          title="Sur ta page"
          name={recipe.name}
          calories={recipe.perServingMacros.calories}
          proteins={recipe.perServingMacros.protein}
          ingredients={recipe.ingredients.length}
          steps={recipeSteps(recipe.instructions).length}
          confidence={recipe.confidence}
        />
        <Version
          isNew
          title="La nouvelle"
          name={fresh.title}
          calories={fresh.perServing.calories}
          proteins={fresh.perServing.proteins}
          ingredients={fresh.ingredients.length}
          steps={recipeSteps(fresh.instructions).length}
          confidence={fresh.confidence}
        />
      </div>
      <div className="mt-4 flex gap-2.5">
        <button type="button" onClick={onDone} className={cn(SOFT_BUTTON, "h-[52px] flex-1")}>
          Garder ma page
        </button>
        <button
          type="button"
          disabled={update.isPending}
          onClick={apply}
          className={cn(MAIN_BUTTON, "h-[52px] flex-1")}
        >
          Prendre la nouvelle
        </button>
      </div>
    </>
  );
}

function Version({
  title,
  name,
  calories,
  proteins,
  ingredients,
  steps,
  confidence,
  isNew = false,
}: {
  title: string;
  name: string;
  calories: number;
  proteins: number;
  ingredients: number;
  steps: number;
  confidence: ImportedRecipe["confidence"] | null;
  isNew?: boolean;
}) {
  return (
    <section
      aria-label={title}
      className={cn(CARD_SURFACE, "p-3.5", isNew && "border-primary-glow/60")}
    >
      <h3 className={cn("text-[13px] font-bold", isNew ? "text-primary-glow" : "text-[#c3c3cf]")}>
        {title}
      </h3>
      <p className="mt-1 font-card text-[21px] font-extrabold leading-[1.05]">
        {recipeTitle(name)}
      </p>
      <p className="mt-2 text-[14px] font-semibold leading-snug">
        {Math.round(calories)} kcal
        <br />
        {Math.round(proteins)} g de protéines
      </p>
      <p className={cn(SOFT_TEXT, "mt-1.5")}>
        {ingredients} ingrédient{ingredients > 1 ? "s" : ""}, {steps} étape{steps > 1 ? "s" : ""}
        {confidence !== null && (
          <>
            <br />
            Fiabilité {confidenceLabel(confidence).toLowerCase()}
          </>
        )}
      </p>
    </section>
  );
}
