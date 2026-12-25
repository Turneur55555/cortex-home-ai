import type { ImportedMacros } from "@/lib/nutrition/recipeImport";

const CELLS: Array<{ key: keyof ImportedMacros; label: string; suffix: string }> = [
  { key: "calories", label: "kcal", suffix: "" },
  { key: "proteins", label: "Prot.", suffix: "g" },
  { key: "carbs", label: "Gluc.", suffix: "g" },
  { key: "fats", label: "Lip.", suffix: "g" },
  { key: "fiber", label: "Fibres", suffix: "g" },
];

/** Valeurs d'une recette par portion, modifiables sur place. */
export function RecipeMacroGrid({
  macros,
  editing,
  onChange,
}: {
  macros: ImportedMacros;
  editing: boolean;
  onChange: (patch: Partial<ImportedMacros>) => void;
}) {
  return (
    <div className="mt-2.5 grid grid-cols-5 gap-2">
      {CELLS.map(({ key, label, suffix }) => (
        <div
          key={key}
          className="rounded-xl border border-border/60 bg-surface px-2 py-2 text-center"
        >
          {editing ? (
            <input
              type="number"
              min={0}
              step={0.1}
              value={macros[key]}
              onChange={(e) => onChange({ [key]: Number(e.target.value) || 0 })}
              className="w-full bg-transparent text-center text-sm font-bold tabular-nums outline-none"
            />
          ) : (
            <p className="text-sm font-bold tabular-nums">
              {macros[key]}
              {suffix}
            </p>
          )}
          <p className="mt-0.5 text-[10px] text-muted-foreground">{label}</p>
        </div>
      ))}
    </div>
  );
}
