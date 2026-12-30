import { useState, type FormEvent } from "react";
import { FoodItem } from "@/components/fitness/meals/FoodItem";
import { DragSheet, SheetFooter } from "@/components/shared/DragSheet";
import { Field, FormGroup, SubmitButton } from "@/components/shared/FormComponents";
import { useUpdateRecipe, type RecipeWithMacros } from "@/hooks/useRecipes";
import { recognizeFood } from "@/lib/nutrition/foodFamilies";
import { ingredientName, recipeSteps, rescaleMacros, unitLabel } from "@/lib/nutrition/notebook";
import { formatDecimal, parseDecimal } from "@/lib/nutrition/weight";
import { cn } from "@/lib/utils";

const MACROS = [
  ["calories", "Calories"],
  ["proteins", "Protéines (g)"],
  ["carbs", "Glucides (g)"],
  ["fats", "Lipides (g)"],
  ["fiber", "Fibres (g)"],
] as const;
type Macros = Record<(typeof MACROS)[number][0], number>;

/** Ce qui est écrit dans un champ : un nombre positif, ou rien. */
const amount = (text: string) => {
  const value = parseDecimal(text);
  return value !== null && value >= 0 ? value : null;
};
const writtenAmounts = ({
  quantity,
  grams,
}: {
  quantity: number | null;
  grams: number | null;
}) => ({
  quantity: formatDecimal(quantity),
  grams: formatDecimal(grams),
});
const minutes = (text: string) => {
  const value = amount(text);
  return value ? Math.round(value) : null;
};

/** Tout ce qui est écrit sur la page se corrige ici. */
export function EditRecipeSheet({
  open,
  recipe,
  onClose,
}: {
  open: boolean;
  recipe: RecipeWithMacros;
  onClose: () => void;
}) {
  return (
    <DragSheet open={open} title="Modifier" onClose={onClose}>
      <EditForm recipe={recipe} onSaved={onClose} />
    </DragSheet>
  );
}

function EditForm({ recipe, onSaved }: { recipe: RecipeWithMacros; onSaved: () => void }) {
  const update = useUpdateRecipe();
  const [name, setName] = useState(recipe.name);
  const [prep, setPrep] = useState(formatDecimal(recipe.prep_minutes));
  const [cook, setCook] = useState(formatDecimal(recipe.cook_minutes));
  const [steps, setSteps] = useState(() => recipeSteps(recipe.instructions).join("\n"));
  const [servings, setServings] = useState(formatDecimal(recipe.servings));
  const [rows, setRows] = useState(() => recipe.ingredients.map(writtenAmounts));
  const { calories, protein, carbs, fat } = recipe.perServingMacros;
  const [macros, setMacros] = useState<Macros>({
    calories,
    proteins: protein,
    carbs,
    fats: fat,
    fiber: recipe.per_serving_fiber ?? 0,
  });
  /** Ce qui est en train de s'écrire dans un champ de valeur : « 12, » n'est pas encore un nombre. */
  const [typing, setTyping] = useState<{ key: keyof Macros; text: string } | null>(null);

  const dishOf = (nextServings: string, nextRows: typeof rows) => ({
    servings: Math.max(1, Math.round(amount(nextServings) ?? 1)),
    ingredients: nextRows.map(({ grams }) => ({ grams: amount(grams) })),
  });
  /** Le plat dont partent les valeurs affichées : le calcul repart toujours de lui, jamais d'un poids à moitié tapé. */
  const [start, setStart] = useState(() => ({ macros, dish: dishOf(servings, rows) }));

  const changeDish = (nextServings: string, nextRows: typeof rows) => {
    setServings(nextServings);
    setRows(nextRows);
    setMacros(rescaleMacros(start.macros, start.dish, dishOf(nextServings, nextRows)));
  };
  const changeRow = (index: number, change: Partial<(typeof rows)[number]>) =>
    changeDish(
      servings,
      rows.map((row, i) => (i === index ? { ...row, ...change } : row)),
    );
  /** « 2 œufs, 120 g » → « 3 œufs, 180 g » : le poids suit la quantité. */
  const changeQuantity = (index: number, text: string) => {
    const { quantity, grams } = recipe.ingredients[index];
    const next = amount(text);
    const follows = quantity && grams && next !== null;
    changeRow(index, {
      quantity: text,
      ...(follows && { grams: formatDecimal((grams * next) / quantity, 0) }),
    });
  };
  const changeMacro = (key: keyof Macros, text: string) => {
    const next = { ...macros, [key]: amount(text) ?? 0 };
    setTyping({ key, text });
    setMacros(next);
    setStart({ macros: next, dish: dishOf(servings, rows) });
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    const dish = dishOf(servings, rows);
    const changed = rows.some((row, i) => {
      const before = writtenAmounts(recipe.ingredients[i]);
      return row.quantity !== before.quantity || row.grams !== before.grams;
    });
    update.mutate(
      {
        id: recipe.id,
        name: name.trim() || recipe.name,
        servings: dish.servings,
        prep_minutes: minutes(prep),
        cook_minutes: minutes(cook),
        per_serving_calories: macros.calories,
        per_serving_proteins: macros.proteins,
        per_serving_carbs: macros.carbs,
        per_serving_fats: macros.fats,
        per_serving_fiber: macros.fiber,
        instructions: steps.trim() || null,
        // Envoyer les ingrédients les réécrit tous : seulement quand l'un d'eux a changé.
        ...(changed && {
          ingredients: recipe.ingredients.map(({ name, unit, category }, i) => ({
            name,
            unit,
            category,
            quantity: amount(rows[i].quantity),
            grams: dish.ingredients[i].grams,
          })),
        }),
      },
      { onSuccess: onSaved },
    );
  };

  return (
    <form onSubmit={save} className="space-y-3.5">
      <Field id="recipe-name" label="Nom" value={name} onChange={setName} />
      <div className="grid grid-cols-3 gap-2.5">
        <Field
          id="recipe-servings"
          label="Parts"
          inputMode="numeric"
          value={servings}
          onChange={(text) => changeDish(text, rows)}
        />
        <Field
          id="recipe-prep"
          label="Préparer (min)"
          inputMode="numeric"
          value={prep}
          onChange={setPrep}
        />
        <Field
          id="recipe-cook"
          label="Cuire (min)"
          inputMode="numeric"
          value={cook}
          onChange={setCook}
        />
      </div>

      {recipe.ingredients.length > 0 && (
        <FormGroup title="Ingrédients">
          <ul className="space-y-2">
            {recipe.ingredients.map((ingredient, i) => {
              const label = ingredientName(ingredient.name);
              const weighed = ingredient.unit === "g";
              return (
                <li key={ingredient.id} className="flex items-center gap-2">
                  <FoodItem drawing={recognizeFood(ingredient.name).family} size={26} />
                  <span className="min-w-0 flex-1 text-[14px] font-semibold leading-[1.15]">
                    {label}
                  </span>
                  {!weighed && (
                    <Amount
                      label={`Quantité : ${label}`}
                      unit={unitLabel(ingredient.unit)}
                      value={rows[i].quantity}
                      onChange={(text) => changeQuantity(i, text)}
                    />
                  )}
                  <Amount
                    label={`Poids : ${label}`}
                    value={rows[i].grams}
                    onChange={(text) =>
                      changeRow(i, { grams: text, ...(weighed && { quantity: text }) })
                    }
                  />
                </li>
              );
            })}
          </ul>
        </FormGroup>
      )}

      <FormGroup title="Par part">
        <div className="grid grid-cols-3 gap-2.5">
          {MACROS.map(([key, label]) => (
            <Field
              key={key}
              id={`recipe-${key}`}
              label={label}
              inputMode="decimal"
              value={typing?.key === key ? typing.text : formatDecimal(macros[key], 1)}
              onChange={(text) => changeMacro(key, text)}
            />
          ))}
        </div>
        <p className="mt-2.5 text-[12.5px] leading-snug text-[#a9a9b8]">
          Un poids ou un nombre de parts changé plus haut les recalcule.
        </p>
      </FormGroup>

      <Field
        id="recipe-steps"
        label="Étapes, une par ligne"
        textarea
        rows={8}
        value={steps}
        onChange={setSteps}
      />
      <SheetFooter>
        <SubmitButton pending={update.isPending}>Enregistrer</SubmitButton>
      </SheetFooter>
    </form>
  );
}

/** Une quantité et son unité dessous ; un poids, « g » dans le champ. */
function Amount({
  label,
  unit,
  value,
  onChange,
}: {
  label: string;
  unit?: string;
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <label className="relative w-[76px] shrink-0">
      <span className="sr-only">{label}</span>
      <input
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-11 w-full rounded-xl border border-white/10 bg-white/[0.05] pl-2 text-right text-base font-semibold outline-none focus:border-primary/60",
          unit === undefined ? "pr-7" : "pr-2.5",
        )}
      />
      {unit === undefined ? (
        <span aria-hidden className="absolute right-2.5 top-3 text-[13px] text-[#a9a9b8]">
          g
        </span>
      ) : (
        <span aria-hidden className="block truncate text-center text-[11.5px] text-[#a9a9b8]">
          {unit}
        </span>
      )}
    </label>
  );
}
