import { useState } from "react";
import { FolderCog } from "lucide-react";
import { DragSheet } from "@/components/shared/DragSheet";
import { CHOICE_OFF, CHOICE_ON, KICKER, SOFT_BUTTON } from "@/components/shared/noteStyles";
import {
  useAddRecipeToCollection,
  useRemoveRecipeFromCollection,
  type RecipeCollection,
} from "@/hooks/useCollections";
import { useTagRecipe, type RecipeWithMacros } from "@/hooks/useRecipes";
import { RECIPE_TAGS, TAG_LABELS } from "@/lib/nutrition/recipeImport";
import { cn } from "@/lib/utils";
import { CollectionsSheet } from "./CollectionsSheet";

/** Les étiquettes et les collections de la recette. Les siennes, et l'étiquette « Dessert », la rangent dans le carnet. */
export function LabelsSheet({
  open,
  recipe,
  collections,
  members,
  onClose,
}: {
  open: boolean;
  recipe: RecipeWithMacros;
  collections: readonly RecipeCollection[];
  members: ReadonlyMap<string, readonly string[]>;
  onClose: () => void;
}) {
  const tagRecipe = useTagRecipe();
  const add = useAddRecipeToCollection();
  const remove = useRemoveRecipeFromCollection();
  const [managing, setManaging] = useState(false);
  const tags = recipe.tags ?? [];

  return (
    <>
      <DragSheet open={open} title="Étiquettes" onClose={onClose}>
        <Choices
          title="Cette recette est"
          choices={RECIPE_TAGS.map((tag) => ({
            key: tag,
            label: TAG_LABELS[tag],
            on: tags.includes(tag),
          }))}
          onToggle={(tag, on) =>
            tagRecipe.mutate({
              id: recipe.id,
              tags: on ? tags.filter((kept) => kept !== tag) : [...tags, tag],
            })
          }
        />
        <Choices
          title="Mes collections"
          choices={collections.map(({ id, name }) => ({
            key: id,
            label: name,
            on: !!members.get(id)?.includes(recipe.id),
          }))}
          onToggle={(collectionId, on) =>
            (on ? remove : add).mutate({ collectionId, recipeId: recipe.id })
          }
        />
        <button
          type="button"
          onClick={() => setManaging(true)}
          className={cn(SOFT_BUTTON, "mt-5 w-full gap-2")}
        >
          <FolderCog aria-hidden className="h-4 w-4" />
          Gérer mes collections
        </button>
      </DragSheet>
      <CollectionsSheet
        open={managing}
        collections={collections}
        onClose={() => setManaging(false)}
      />
    </>
  );
}

function Choices({
  title,
  choices,
  onToggle,
}: {
  title: string;
  choices: readonly { key: string; label: string; on: boolean }[];
  onToggle: (key: string, on: boolean) => void;
}) {
  return (
    <section aria-label={title} className="mt-4 first:mt-1">
      <h3 className={KICKER}>{title}</h3>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {choices.map(({ key, label, on }) => (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(key, on)}
            className={cn(
              "min-h-11 rounded-full px-4 text-[14px] font-semibold active:scale-[0.98]",
              on ? CHOICE_ON : CHOICE_OFF,
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
