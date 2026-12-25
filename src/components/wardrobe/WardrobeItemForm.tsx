// Formulaire d'une pièce du dressing : catégorie, type, nom, marque, taille, couleur et
// caractéristiques, ces dernières pilotées par la taxonomie de la catégorie.
import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { WARDROBE_ADD_CATEGORIES } from "@/hooks/useWardrobe";
import type { WardrobeItemDraft } from "@/lib/wardrobe/itemDraft";
import {
  WARDROBE_FIT_OPTIONS,
  WARDROBE_PATTERN_OPTIONS,
  WARDROBE_SLEEVE_LENGTH_OPTIONS,
  WARDROBE_USAGE_OPTIONS,
  getCharacteristicsConfig,
  getSizeConfig,
  getSubcategoriesForCategory,
  hasAnyCharacteristic,
} from "@/lib/wardrobe/taxonomy";

const CUSTOM_SIZE_VALUE = "__custom__";

const CONTROL =
  "w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium outline-none focus:border-primary";
const INPUT = `${CONTROL} placeholder:text-muted-foreground/50`;

function Field({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
        {note && <span className="normal-case text-primary/80">· {note}</span>}
      </label>
      {children}
    </div>
  );
}

function Choices<T extends string>({
  options,
  selected,
  onPick,
  className = "px-3",
}: {
  options: ReadonlyArray<{ value: T; label: string }>;
  selected: readonly T[];
  onPick: (value: T) => void;
  className?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onPick(o.value)}
          className={`rounded-full border py-1.5 text-xs font-medium transition-colors ${className} ${
            selected.includes(o.value)
              ? "border-primary/40 bg-primary/15 text-primary"
              : "border-border bg-card text-muted-foreground"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const CATEGORY_OPTIONS = WARDROBE_ADD_CATEGORIES.map((c) => ({ value: c.key, label: c.label }));

export function WardrobeItemForm({
  draft,
  onChange,
  suggested = {},
  detailsOpen,
  onDetailsOpenChange,
}: {
  draft: WardrobeItemDraft;
  onChange: (patch: Partial<WardrobeItemDraft>) => void;
  /** Champs préremplis par l'analyse photo, signalés comme tels. */
  suggested?: Partial<Record<keyof WardrobeItemDraft, boolean>>;
  detailsOpen: boolean;
  onDetailsOpenChange: (open: boolean) => void;
}) {
  const { category } = draft;
  const sizeConfig = category ? getSizeConfig(category) : null;
  const details = category ? getCharacteristicsConfig(category) : null;
  const [customSize, setCustomSize] = useState(
    () => !!draft.size && !sizeConfig?.options.includes(draft.size),
  );
  const note = (key: keyof WardrobeItemDraft) =>
    suggested[key] ? "proposé par Cortex" : undefined;

  return (
    <>
      <Field label="Catégorie">
        <Choices
          className="px-3.5"
          options={CATEGORY_OPTIONS}
          selected={category ? [category] : []}
          onPick={(next) => {
            // Le type précis, la taille et les manches dépendent de la catégorie.
            onChange({ category: next, subcategory: null, size: "", sleeveLength: null });
            setCustomSize(false);
          }}
        />
      </Field>

      {category && (
        <Field label="Type précis" note={note("subcategory")}>
          <select
            value={draft.subcategory ?? ""}
            onChange={(e) => onChange({ subcategory: e.target.value || null })}
            className={CONTROL}
          >
            <option value="">Choisir…</option>
            {getSubcategoriesForCategory(category).map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field label="Nom" note={note("name")}>
        <input
          type="text"
          value={draft.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="T-shirt noir"
          className={INPUT}
        />
      </Field>

      <Field label="Marque">
        <input
          type="text"
          value={draft.brand}
          onChange={(e) => onChange({ brand: e.target.value })}
          placeholder="Facultatif"
          className={INPUT}
        />
      </Field>

      {sizeConfig && (
        <Field label="Taille">
          <select
            value={customSize ? CUSTOM_SIZE_VALUE : draft.size}
            onChange={(e) => {
              const custom = e.target.value === CUSTOM_SIZE_VALUE;
              setCustomSize(custom);
              onChange({ size: custom ? "" : e.target.value });
            }}
            className={CONTROL}
          >
            <option value="">Facultatif</option>
            {sizeConfig.options.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
            <option value={CUSTOM_SIZE_VALUE}>Personnalisée…</option>
          </select>
          {customSize && (
            <input
              type="text"
              value={draft.size}
              onChange={(e) => onChange({ size: e.target.value })}
              placeholder="Ex: 44 long"
              className={`mt-2 ${INPUT}`}
            />
          )}
        </Field>
      )}

      <Field label="Couleur" note={note("primaryColor")}>
        <input
          type="text"
          value={draft.primaryColor}
          onChange={(e) => onChange({ primaryColor: e.target.value })}
          placeholder="Facultatif"
          className={INPUT}
        />
      </Field>

      {details && hasAnyCharacteristic(details) && (
        <div className="rounded-2xl border border-border bg-card/40">
          <button
            type="button"
            onClick={() => onDetailsOpenChange(!detailsOpen)}
            className="flex w-full items-center justify-between px-4 py-3.5 text-sm font-semibold"
          >
            Caractéristiques
            <ChevronDown
              className={`h-4 w-4 text-muted-foreground transition-transform ${detailsOpen ? "rotate-180" : ""}`}
            />
          </button>

          {detailsOpen && (
            <div className="space-y-4 border-t border-border px-4 py-4">
              {details.sleeveLength && (
                <Field label="Manches" note={note("sleeveLength")}>
                  <Choices
                    options={WARDROBE_SLEEVE_LENGTH_OPTIONS}
                    selected={draft.sleeveLength ? [draft.sleeveLength] : []}
                    onPick={(sleeveLength) => onChange({ sleeveLength })}
                  />
                </Field>
              )}

              {details.fit && (
                <Field label="Coupe" note={note("fit")}>
                  <Choices
                    options={WARDROBE_FIT_OPTIONS}
                    selected={draft.fit ? [draft.fit] : []}
                    onPick={(fit) => onChange({ fit })}
                  />
                </Field>
              )}

              {details.material && (
                <Field label="Matière" note={suggested.material ? "estimation Cortex" : undefined}>
                  <input
                    type="text"
                    value={draft.material}
                    onChange={(e) => onChange({ material: e.target.value })}
                    placeholder="Coton, laine, denim…"
                    className={INPUT}
                  />
                </Field>
              )}

              {details.pattern && (
                <Field label="Motif" note={note("pattern")}>
                  <Choices
                    options={WARDROBE_PATTERN_OPTIONS}
                    selected={draft.pattern ? [draft.pattern] : []}
                    onPick={(pattern) => onChange({ pattern })}
                  />
                </Field>
              )}

              {details.usage && (
                <Field label="Usage" note={note("usage")}>
                  <Choices
                    options={WARDROBE_USAGE_OPTIONS}
                    selected={draft.usage}
                    onPick={(value) =>
                      onChange({
                        usage: draft.usage.includes(value)
                          ? draft.usage.filter((u) => u !== value)
                          : [...draft.usage, value],
                      })
                    }
                  />
                </Field>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
