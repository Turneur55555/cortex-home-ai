import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { ProductLabel } from "../../../../supabase/functions/_shared/product-label.ts";
import { DragSheet } from "@/components/shared/DragSheet";
import { Field, SubmitButton } from "@/components/shared/FormComponents";
import { useCreateCustomFoodWithBarcode } from "@/hooks/useCreateCustomFoodWithBarcode";
import { calculateCaloriesFromMacros } from "@/lib/nutrition/macros";
import { seenFromLabel, type SeenFood } from "@/lib/nutrition/viewfinder";
import { formatDecimal, parseDecimal } from "@/lib/nutrition/weight";

/**
 * Un produit que personne ne connaît : son étiquette a rempli ce qu'elle disait, il reste à vérifier et à lui
 * donner un nom. Avec un code-barres, il est enregistré et le prochain scan le trouvera.
 */
export function ProductSheet({
  code,
  label,
  onClose,
  onDone,
}: {
  /** `null` : une étiquette photographiée seule. */
  code: string | null;
  label: ProductLabel | null;
  onClose: () => void;
  onDone: (food: SeenFood) => void;
}) {
  const create = useCreateCustomFoodWithBarcode();
  const [form, setForm] = useState({
    name: label?.name ?? "",
    brand: label?.brand ?? "",
    serving: formatDecimal(label?.serving_grams),
    calories: formatDecimal(label?.kcal100),
    proteins: formatDecimal(label?.proteins100),
    carbs: formatDecimal(label?.carbs100),
    fats: formatDecimal(label?.fats100),
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const name = form.name.trim();
    if (name.length < 2) return void toast.error("Donne un nom au produit.");
    const [proteins, carbs, fats] = [form.proteins, form.carbs, form.fats].map(parseDecimal);
    const typed = parseDecimal(form.calories);
    const calories =
      typed ??
      (proteins != null && carbs != null && fats != null
        ? calculateCaloriesFromMacros(proteins, carbs, fats)
        : null);
    if (calories == null) return void toast.error("Indique au moins ses calories.");
    const isWrong = (value: number | null, max: number) =>
      value != null && (value < 0 || value > max);
    if (isWrong(calories, 900) || [proteins, carbs, fats].some((v) => isWrong(v, 100))) {
      return void toast.error("Pour 100 g : 900 kcal et 100 g au plus.");
    }
    const serving = parseDecimal(form.serving);
    const brand = form.brand.trim() || null;
    if (code) {
      try {
        await create.mutateAsync({
          barcode: code,
          name,
          brand: brand ?? undefined,
          calories,
          proteins,
          carbs,
          fats,
          servingGrams: serving != null && serving > 0 ? serving : null,
          servingUnit: "g",
        });
      } catch (error) {
        const known = error instanceof Error && error.message.includes("barcode_exists");
        return void toast.error(
          known
            ? "Ce code-barres est déjà enregistré. Rescanne-le."
            : "Le produit n'a pas été enregistré. Réessaie.",
        );
      }
    }
    const values = {
      name,
      brand,
      serving_grams: serving != null && serving > 0 ? serving : null,
      kcal100: calories,
      proteins100: proteins ?? 0,
      carbs100: carbs ?? 0,
      fats100: fats ?? 0,
    };
    onDone(seenFromLabel(values, code));
  };

  const field = (key: keyof typeof form, title: string, numeric = true) => (
    <Field
      label={title}
      value={form[key]}
      inputMode={numeric ? "decimal" : undefined}
      onChange={(value) => setForm((current) => ({ ...current, [key]: value }))}
    />
  );
  return (
    <DragSheet
      open
      title="Nouveau produit"
      subtitle={
        code
          ? "Enregistré une fois, reconnu à chaque scan."
          : "Vérifie ce que j'ai lu sur l'étiquette."
      }
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3.5 pb-1">
        {field("name", "Nom", false)}
        <div className="grid grid-cols-2 gap-3">
          {field("brand", "Marque", false)}
          {field("serving", "Une portion (g)")}
        </div>
        <fieldset>
          <legend className="mb-2 text-[14.5px] font-bold">Pour 100 g</legend>
          <div className="grid grid-cols-2 gap-3">
            {field("calories", "Calories (kcal)")}
            {field("proteins", "Protéines (g)")}
            {field("carbs", "Glucides (g)")}
            {field("fats", "Lipides (g)")}
          </div>
        </fieldset>
        <SubmitButton pending={create.isPending}>Ajouter</SubmitButton>
      </form>
    </DragSheet>
  );
}
