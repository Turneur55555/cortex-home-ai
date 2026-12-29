import { useMemo } from "react";
import {
  buildGramPresets,
  calculateNutritionFromGrams,
  formatDecimal,
  parseDecimal,
  per100FromFood,
  type WeightPreset,
} from "@/lib/nutrition/weight";
import type { FoodSuggestion } from "@/services/foodSuggestion";

interface Props {
  food: FoodSuggestion;
  /** Saisie brute du poids (grammes) — unique source de vérité, possédée par l'appelant. */
  value: string;
  onChange: (value: string) => void;
  /** Afficher les raccourcis ½ / ¾ / ×2 (défaut : true). */
  quickScale?: boolean;
}

/**
 * Sélecteur de poids — composant entièrement contrôlé, sans état propre.
 * `value` (texte saisi) est l'unique source de vérité, possédée par l'appelant.
 * Preset actif, macros, erreurs : tout est dérivé de `value` à chaque rendu,
 * jamais stocké séparément — aucun risque de désynchronisation.
 */
export function WeightSelector({ food, value, onChange, quickScale = true }: Props) {
  const presets = useMemo(() => buildGramPresets(food), [food]);

  const parsed = parseDecimal(value);
  const errorMsg =
    value.trim() === ""
      ? null
      : parsed == null
        ? "Saisissez un nombre (ex. 33 ou 33,5)"
        : parsed <= 0
          ? "Le poids doit être supérieur à 0"
          : null;

  const calc = calculateNutritionFromGrams(value, per100FromFood(food));

  const applyPreset = (p: WeightPreset) => onChange(formatDecimal(p.grams));

  const scaleBy = (factor: number) => {
    if (parsed == null || parsed <= 0) return;
    onChange(formatDecimal(Math.round(parsed * factor * 10) / 10));
  };

  const adjustBy = (delta: number) => {
    const cur = parsed ?? 0;
    const next = Math.max(10, Math.round((cur + delta) * 10) / 10);
    onChange(formatDecimal(next));
  };

  return (
    <div className="space-y-3 rounded-3xl border border-white/[0.08] bg-white/[0.03] p-3.5">
      {/* Chips de poids suggéré — le preset actif est calculé, jamais stocké */}
      <div className="flex flex-wrap gap-1.5">
        {presets.map((p) => {
          const active = parsed === p.grams;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p)}
              title={p.hint}
              className={
                "h-11 flex-1 whitespace-nowrap rounded-2xl px-3 text-[13.5px] font-semibold transition-colors " +
                (active ? "bg-primary-bright text-[#191204]" : "bg-white/[0.09]")
              }
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Saisie libre + stepper ± */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => adjustBy(-10)}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/[0.09] text-xl font-bold active:scale-95"
          aria-label="Diminuer de 10 g"
        >
          −
        </button>
        <input
          type="text"
          inputMode="decimal"
          aria-label="Poids en grammes"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          placeholder="ex. 100"
          className={
            "h-12 min-w-0 flex-1 rounded-2xl border bg-white/[0.05] px-2 text-center font-card text-2xl font-bold outline-none focus:border-primary-bright " +
            (errorMsg ? "border-destructive" : "border-white/10")
          }
        />
        <span className="text-sm font-semibold text-muted-foreground">g</span>
        <button
          type="button"
          onClick={() => adjustBy(10)}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/[0.09] text-xl font-bold active:scale-95"
          aria-label="Augmenter de 10 g"
        >
          +
        </button>
        {!errorMsg && calc.totalGrams > 0 && (
          <span className="whitespace-nowrap text-[13px] text-[#c3c3cf]">
            {calc.calories ?? "?"} kcal
          </span>
        )}
      </div>

      {/* Raccourcis d'ajustement */}
      {quickScale && (
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: "½", f: 0.5 },
            { label: "¾", f: 0.75 },
            { label: "×2", f: 2 },
          ].map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => scaleBy(s.f)}
              className="h-11 flex-1 rounded-2xl bg-white/[0.09] text-[13.5px] font-semibold active:scale-95"
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="text-[11px] text-destructive">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
