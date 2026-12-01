import { useState } from "react";
import { BookCheck, Trash2 } from "lucide-react";
import {
  applyAiItemEdit,
  rescaleMacrosForGrams,
  type AiMealItem,
} from "@/lib/nutrition/aiMealGrounding";
import { formatDecimal, parseDecimal, safeGrams } from "@/lib/nutrition/weight";

/**
 * Révision des aliments proposés par l'IA (photo du repas, saisie vocale) :
 * une ligne par aliment, modifiable ou retirable, puis les totaux. Partagée par
 * `MealScanSheet` et `VoiceLogSheet`, qui dupliquaient ce bloc à l'identique.
 *
 * Corriger le poids recalcule les macros à la même densité tant que le joueur
 * ne les a pas modifiés lui-même (`applyAiItemEdit`) : avant, les kcal de
 * l'ancien poids étaient gardés et la valeur /100 g enregistrée était fausse.
 */

type MacroField = "calories" | "fats" | "carbs" | "proteins";

interface Draft {
  name: string;
  grams: string;
  calories: string;
  proteins: string;
  carbs: string;
  fats: string;
  /** Le joueur a modifié un macro : ils ne suivent plus le poids. */
  macrosTouched: boolean;
}

const FIELD_LABEL: Record<MacroField, string> = {
  calories: "kcal",
  fats: "lip",
  carbs: "gluc",
  proteins: "prot",
};

const fmt1 = (v: number) => Math.round(v * 10) / 10;

function aiItemsTotals(items: ReadonlyArray<AiMealItem>) {
  return items.reduce(
    (acc, i) => ({
      calories: acc.calories + i.calories,
      proteins: acc.proteins + i.proteins,
      carbs: acc.carbs + i.carbs,
      fats: acc.fats + i.fats,
    }),
    { calories: 0, proteins: 0, carbs: 0, fats: 0 },
  );
}

interface AiMealItemsReviewProps {
  items: AiMealItem[];
  onItemsChange: (items: AiMealItem[]) => void;
  editingIdx: number | null;
  onEditingIdxChange: (idx: number | null) => void;
}

export function AiMealItemsReview({
  items,
  onItemsChange,
  editingIdx,
  onEditingIdxChange,
}: AiMealItemsReviewProps) {
  const [draft, setDraft] = useState<Draft | null>(null);

  const startEdit = (idx: number) => {
    const it = items[idx];
    if (!it) return;
    onEditingIdxChange(idx);
    setDraft({
      name: it.name,
      grams: formatDecimal(it.grams),
      calories: formatDecimal(it.calories),
      proteins: formatDecimal(it.proteins),
      carbs: formatDecimal(it.carbs),
      fats: formatDecimal(it.fats),
      macrosTouched: false,
    });
  };

  const closeEdit = () => {
    onEditingIdxChange(null);
    setDraft(null);
  };

  const commitEdit = (idx: number) => {
    const original = items[idx];
    if (draft && original) {
      const next = applyAiItemEdit(original, {
        name: draft.name,
        grams: safeGrams(parseDecimal(draft.grams)),
        calories: parseDecimal(draft.calories),
        proteins: parseDecimal(draft.proteins),
        carbs: parseDecimal(draft.carbs),
        fats: parseDecimal(draft.fats),
      });
      onItemsChange(items.map((item, i) => (i === idx ? next : item)));
    }
    closeEdit();
  };

  const removeItem = (idx: number) => {
    onItemsChange(items.filter((_, i) => i !== idx));
    if (editingIdx === idx) closeEdit();
  };

  // Le poids change : tant que les macros n'ont pas été touchés, ils suivent
  // à l'écran (le joueur voit les kcal du nouveau poids avant de valider).
  const onGramsInput = (idx: number, value: string) => {
    setDraft((d) => {
      if (!d) return d;
      const next = { ...d, grams: value };
      const original = items[idx];
      if (d.macrosTouched || !original) return next;
      const rescaled = rescaleMacrosForGrams(original, safeGrams(parseDecimal(value)));
      if (!rescaled) return next;
      return {
        ...next,
        calories: formatDecimal(rescaled.calories),
        proteins: formatDecimal(rescaled.proteins),
        carbs: formatDecimal(rescaled.carbs),
        fats: formatDecimal(rescaled.fats),
      };
    });
  };

  const totals = aiItemsTotals(items);

  return (
    <>
      <ul className="space-y-2">
        {items.map((item, idx) => {
          const isEditing = editingIdx === idx;
          const someoneElseEditing = editingIdx != null && !isEditing;
          return (
            <li
              key={idx}
              className={
                "rounded-xl border bg-card transition-all " +
                (isEditing
                  ? "border-primary shadow-elevated ring-1 ring-primary/40"
                  : "border-border") +
                (someoneElseEditing ? " pointer-events-none opacity-40" : "")
              }
            >
              {isEditing && draft ? (
                <div className="space-y-2 p-3">
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft((d) => (d ? { ...d, name: e.target.value } : d))}
                    autoComplete="off"
                    autoFocus
                    aria-label="Nom de l'aliment"
                    className="w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-base outline-none focus:border-primary"
                  />
                  <div>
                    <label className="mb-0.5 block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Poids (g)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={draft.grams}
                      onChange={(e) => onGramsInput(idx, e.target.value)}
                      autoComplete="off"
                      aria-label="Poids en grammes"
                      className="w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-base outline-none focus:border-primary"
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(["calories", "fats", "carbs", "proteins"] as const).map((field) => (
                      <div key={field}>
                        <label className="mb-0.5 block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          {FIELD_LABEL[field]}
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={draft[field]}
                          onChange={(e) =>
                            setDraft((d) =>
                              d ? { ...d, [field]: e.target.value, macrosTouched: true } : d,
                            )
                          }
                          autoComplete="off"
                          aria-label={FIELD_LABEL[field]}
                          className="w-full rounded-lg border border-border bg-surface px-2 py-2 text-base outline-none focus:border-primary"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={closeEdit}
                      className="flex-1 rounded-lg border border-border bg-surface py-3 text-sm font-semibold text-muted-foreground active:scale-[0.98]"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={() => commitEdit(idx)}
                      className="flex-[2] rounded-lg bg-primary/10 py-3 text-sm font-semibold text-primary active:scale-[0.98]"
                    >
                      Valider
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {safeGrams(item.grams) != null ? `${formatDecimal(item.grams)} g · ` : ""}
                      {Math.round(item.calories)} kcal · L{fmt1(item.fats)} G{fmt1(item.carbs)} P
                      {fmt1(item.proteins)}
                    </p>
                    {item.groundedOn && (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                        <BookCheck className="h-3 w-3" aria-hidden />
                        {item.groundedBy === "catalog"
                          ? "Valeurs de la table CIQUAL"
                          : "Valeurs de ton journal"}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => startEdit(idx)}
                    disabled={someoneElseEditing}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground active:bg-muted disabled:opacity-40"
                    aria-label="Modifier"
                  >
                    <span className="text-sm">✎</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    disabled={someoneElseEditing}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground active:bg-destructive/10 active:text-destructive disabled:opacity-40"
                    aria-label="Retirer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="rounded-xl bg-surface px-3 py-2 text-center text-xs">
        <span className="font-bold text-primary">{Math.round(totals.calories)}</span> kcal · L
        {fmt1(totals.fats)} G{fmt1(totals.carbs)} P{fmt1(totals.proteins)}
      </div>
    </>
  );
}
