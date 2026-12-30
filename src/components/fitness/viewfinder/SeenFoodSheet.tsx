import { useState } from "react";
import { BookCheck, Pencil, Trash2 } from "lucide-react";
import { WeightSelector } from "@/components/fitness/WeightSelector";
import { kcal } from "@/components/fitness/fridge/FridgeShelves";
import { DragSheet } from "@/components/shared/DragSheet";
import { Field } from "@/components/shared/FormComponents";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { capitalizeFood, recognizeFood } from "@/lib/nutrition/foodFamilies";
import { foodMacros } from "@/lib/nutrition/fridge";
import { clampMacroSet } from "@/lib/nutrition/meals";
import type { SeenFood } from "@/lib/nutrition/viewfinder";
import { formatDecimal, parseDecimal } from "@/lib/nutrition/weight";

const FROM: Record<NonNullable<SeenFood["values"]>, string> = {
  journal: "Valeurs de ton journal",
  catalog: "Valeurs de la table CIQUAL",
  label: "Valeurs de l'étiquette",
  product: "Valeurs du produit",
};
const FIELDS = [
  { key: "calories", label: "Calories (kcal)" },
  { key: "proteins", label: "Protéines (g)" },
  { key: "carbs", label: "Glucides (g)" },
  { key: "fats", label: "Lipides (g)" },
] as const;

/** Corriger un aliment reconnu : son poids, puis au besoin son nom et ses valeurs. */
export function SeenFoodSheet({
  food,
  onClose,
  onDone,
  onRemove,
}: {
  food: SeenFood;
  onClose: () => void;
  onDone: (food: SeenFood) => void;
  onRemove: () => void;
}) {
  const [text, setText] = useState(() => formatDecimal(food.grams));
  const [typed, setTyped] = useState<Record<string, string> | null>(null);
  const grams = food.grams == null ? null : parseDecimal(text);
  const valid = food.grams == null || (grams != null && grams > 0);
  const sized: SeenFood = food.grams == null || !valid ? food : { ...food, grams };
  const macros = foodMacros(sized);
  const n = (value: number | null) => Math.round(value ?? 0);
  const title = capitalizeFood(food.label);

  const edit = () =>
    setTyped({
      name: food.name,
      ...Object.fromEntries(FIELDS.map(({ key }) => [key, formatDecimal(macros[key], 1)])),
    });
  /** Les valeurs tapées sont celles de ce poids ; le journal les garde pour 100 g. */
  const corrected = (): SeenFood => {
    if (!typed) return sized;
    const name = typed.name.trim() || food.name;
    const untouched =
      name === food.name && FIELDS.every(({ key }) => typed[key] === formatDecimal(macros[key], 1));
    if (untouched) return sized;
    const values = clampMacroSet({
      calories: parseDecimal(typed.calories) ?? 0,
      proteins: parseDecimal(typed.proteins) ?? 0,
      carbs: parseDecimal(typed.carbs) ?? 0,
      fats: parseDecimal(typed.fats) ?? 0,
    });
    const per = (value: number) =>
      sized.grams == null ? value : Math.round((value / sized.grams) * 1000) / 10;
    return {
      ...sized,
      name,
      ...recognizeFood(name),
      base: {
        calories: per(values.calories),
        proteins: per(values.proteins),
        carbs: per(values.carbs),
        fats: per(values.fats),
      },
      values: null,
      foodId: null,
    };
  };

  return (
    <DragSheet
      open
      title={title}
      subtitle={capitalizeFood(food.name) === title ? undefined : food.name}
      onClose={onClose}
    >
      {food.grams != null && (
        <WeightSelector
          food={{ id: food.id, name: food.name, ...food.base }}
          value={text}
          onChange={setText}
        />
      )}
      {typed ? (
        <div className="mt-4 space-y-3">
          <Field label="Nom" value={typed.name} onChange={(name) => setTyped({ ...typed, name })} />
          <div className="grid grid-cols-2 gap-3">
            {FIELDS.map(({ key, label }) => (
              <Field
                key={key}
                label={label}
                inputMode="decimal"
                value={typed[key]}
                onChange={(value) => setTyped({ ...typed, [key]: value })}
              />
            ))}
          </div>
        </div>
      ) : (
        <>
          <p className={`mt-3 ${SOFT_TEXT}`}>
            <b className="text-foreground">
              {kcal(macros.calories)}, {n(macros.proteins)} g de protéines
            </b>
            , {n(macros.carbs)} g de glucides, {n(macros.fats)} g de lipides
          </p>
          <p className={`mt-1 flex items-center gap-1.5 ${SOFT_TEXT}`}>
            {food.values && <BookCheck aria-hidden className="h-4 w-4 text-primary-bright" />}
            {food.values ? FROM[food.values] : "Estimé par l'IA, à vérifier"}
          </p>
        </>
      )}
      <button
        type="button"
        disabled={!valid}
        onClick={() => onDone(corrected())}
        className={`${MAIN_BUTTON} mt-4 h-[52px] w-full text-[15px]`}
      >
        C'est bon
      </button>
      <div className="mt-2.5 flex gap-2">
        {!typed && (
          <button
            type="button"
            onClick={edit}
            className={`${SOFT_BUTTON} flex-1 gap-1.5 whitespace-nowrap`}
          >
            <Pencil aria-hidden className="h-4 w-4" />
            Nom et valeurs
          </button>
        )}
        <button
          type="button"
          onClick={onRemove}
          className={`${SOFT_BUTTON} flex-1 gap-1.5 whitespace-nowrap text-destructive`}
        >
          <Trash2 aria-hidden className="h-4 w-4" />
          Enlever
        </button>
      </div>
    </DragSheet>
  );
}
