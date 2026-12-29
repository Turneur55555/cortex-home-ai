import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Field, Sheet, SubmitButton } from "@/components/shared/FormComponents";
import { useAuth } from "@/hooks/use-auth";
import { customFoodsRepo } from "@/hooks/useCustomFoods";
import { recognizeFood } from "@/lib/nutrition/foodFamilies";
import { portionFood, type FridgeFood } from "@/lib/nutrition/fridge";
import { plainFoodName } from "@/lib/nutrition/habits";
import { calculateCaloriesFromMacros } from "@/lib/nutrition/macros";
import { parseDecimal } from "@/lib/nutrition/weight";

type Values = {
  calories: number | null;
  proteins: number | null;
  carbs: number | null;
  fats: number | null;
};

/**
 * Crée un aliment : il rejoint « Mes aliments » et sort du frigo, à noter avec le reste. L'enregistrement
 * ne bloque jamais le repas en cours.
 */
export function CreateFoodSheet({
  initialName,
  onClose,
  onCreated,
}: {
  initialName: string;
  onClose: () => void;
  onCreated: (food: FridgeFood) => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: initialName,
    grams: "",
    calories: "",
    proteins: "",
    carbs: "",
    fats: "",
  });

  /** Les trois macros suffisent à trouver les calories. */
  const setMacro = (field: "proteins" | "carbs" | "fats") => (value: string) =>
    setForm((previous) => {
      const next = { ...previous, [field]: value };
      const [p, c, f] = [next.proteins, next.carbs, next.fats].map(parseDecimal);
      if (p != null && c != null && f != null && p >= 0 && c >= 0 && f >= 0)
        next.calories = String(calculateCaloriesFromMacros(p, c, f));
      return next;
    });

  const saveToMine = async (name: string, values: Values) => {
    if (!user) return;
    const patch = {
      name,
      calories: values.calories ?? 0,
      proteins: values.proteins ?? 0,
      carbs: values.carbs ?? 0,
      fats: values.fats ?? 0,
    };
    const known = (await customFoodsRepo.list(user.id)).find(
      (row) => plainFoodName(row.name) === plainFoodName(name),
    );
    if (known) await customFoodsRepo.update(known.id, user.id, patch);
    else
      await customFoodsRepo.create(user.id, {
        food_id: null,
        brand: null,
        default_serving_grams: null,
        ...patch,
      });
    await queryClient.invalidateQueries({ queryKey: ["custom_foods"] });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const name = form.name.trim();
    if (name.length < 2) {
      toast.error("Donne un nom à l'aliment.");
      return;
    }
    const values: Values = {
      calories: parseDecimal(form.calories),
      proteins: parseDecimal(form.proteins),
      carbs: parseDecimal(form.carbs),
      fats: parseDecimal(form.fats),
    };
    if (values.calories == null) {
      toast.error("Indique au moins ses calories.");
      return;
    }
    const outOfRange = (value: number | null, max: number) =>
      value != null && (value < 0 || value > max);
    if (
      outOfRange(values.calories, 10000) ||
      [values.proteins, values.carbs, values.fats].some((value) => outOfRange(value, 1000))
    ) {
      toast.error("Valeurs hors limites : 10 000 kcal et 1 000 g au plus, rien de négatif.");
      return;
    }
    const grams = parseDecimal(form.grams);
    const weighed = grams != null && grams > 0;
    const per100 = (value: number | null) =>
      value == null || !weighed ? value : Math.round((value / grams) * 1000) / 10;
    const base: Values = {
      calories: per100(values.calories),
      proteins: per100(values.proteins),
      carbs: per100(values.carbs),
      fats: per100(values.fats),
    };
    onCreated(
      weighed
        ? { name, ...recognizeFood(name), grams, base, source: "manual", foodId: null }
        : portionFood({ name, ...values }, "manual"),
    );
    saveToMine(name, base).catch(() => {
      toast.error("L'aliment n'a pas rejoint « Mes aliments ».");
    });
  };

  const field = (key: "name" | "grams" | "calories", label: string) => (
    <Field
      label={label}
      value={form[key]}
      inputMode={key === "name" ? undefined : "decimal"}
      onChange={(value) => setForm({ ...form, [key]: value })}
    />
  );
  return (
    <Sheet title="Nouvel aliment" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {field("name", "Nom")}
        {field("grams", "Poids mangé, en grammes (facultatif)")}
        <div className="grid grid-cols-3 gap-3">
          <Field
            label="Protéines (g)"
            inputMode="decimal"
            value={form.proteins}
            onChange={setMacro("proteins")}
          />
          <Field
            label="Glucides (g)"
            inputMode="decimal"
            value={form.carbs}
            onChange={setMacro("carbs")}
          />
          <Field
            label="Lipides (g)"
            inputMode="decimal"
            value={form.fats}
            onChange={setMacro("fats")}
          />
        </div>
        {field("calories", "Calories pour ce poids")}
        <SubmitButton pending={false}>Ajouter</SubmitButton>
      </form>
    </Sheet>
  );
}
