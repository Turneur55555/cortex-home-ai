// Saisie complète d'une mesure corporelle : ajout, ou modification quand `row` est fourni.
import { useState } from "react";
import { Field, FormGroup, Sheet, SubmitButton } from "@/components/shared/FormComponents";
import { useAddBodyMeasurement, useUpdateBodyMeasurement } from "@/hooks/use-fitness";
import type { Tables } from "@/integrations/supabase/types";
import { localDateYMD } from "@/lib/dates";
import {
  BODY_FAT_DIRECT_ENTRY_METHODS,
  BODY_FAT_METHOD_LABELS,
  isKnownBodyFatMethod,
  resolveBodyFatMethod,
  type BodyFatMethod,
} from "@/lib/fitness/bodyComposition";

const GROUPS = [
  {
    title: "Composition corporelle",
    subtitle: "Données globales",
    columns: "grid-cols-3",
    fields: { weight: "Poids (kg)", muscle_mass: "MM (kg)", body_fat: "MG (%)" },
  },
  {
    title: "Tronc",
    subtitle: "Tour en cm",
    columns: "grid-cols-3",
    fields: { chest: "Poitrine", waist: "Taille", hips: "Hanches" },
  },
  {
    title: "Bras",
    subtitle: "Tour contracté en cm",
    columns: "grid-cols-2",
    fields: { left_arm: "Bras gauche", right_arm: "Bras droit" },
  },
  {
    title: "Jambes",
    subtitle: "Tour de cuisse en cm",
    columns: "grid-cols-2",
    fields: { left_thigh: "Cuisse gauche", right_thigh: "Cuisse droite" },
  },
] as const;

type KeysOf<T> = T extends unknown ? keyof T : never;
type MeasureKey = KeysOf<(typeof GROUPS)[number]["fields"]>;

const MEASURE_KEYS = GROUPS.flatMap((g) => Object.keys(g.fields)) as MeasureKey[];

const mapMeasures = <T,>(value: (key: MeasureKey) => T) =>
  Object.fromEntries(MEASURE_KEYS.map((key) => [key, value(key)])) as Record<MeasureKey, T>;

export function BodyFatMethodPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: BodyFatMethod | null;
  onChange: (method: BodyFatMethod | null) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {BODY_FAT_DIRECT_ENTRY_METHODS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onChange(value === m ? null : m)}
            className={
              "rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors " +
              (value === m
                ? "bg-gradient-primary text-primary-foreground"
                : "border border-border bg-card/50 text-muted-foreground hover:text-foreground")
            }
          >
            {BODY_FAT_METHOD_LABELS[m]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function BodyMeasurementSheet({
  row,
  onClose,
}: {
  row?: Tables<"body_tracking">;
  onClose: () => void;
}) {
  const add = useAddBodyMeasurement();
  const update = useUpdateBodyMeasurement();
  const [date, setDate] = useState(row?.date ?? localDateYMD());
  const [measures, setMeasures] = useState(() => mapMeasures((key) => String(row?.[key] ?? "")));
  const [method, setMethod] = useState<BodyFatMethod | null>(
    isKnownBodyFatMethod(row?.body_fat_method) ? row.body_fat_method : null,
  );
  const [notes, setNotes] = useState(row?.notes ?? "");
  const hasBodyFat = measures.body_fat.trim() !== "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const values = {
      date,
      ...mapMeasures((key) => (measures[key].trim() === "" ? null : Number(measures[key]))),
      body_fat_method: resolveBodyFatMethod(method, hasBodyFat),
      notes: notes.trim() || null,
    };
    await (row ? update.mutateAsync({ id: row.id, patch: values }) : add.mutateAsync(values));
    onClose();
  };

  return (
    <Sheet title={row ? "Modifier la mesure" : "Nouvelle mesure"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Date" type="date" value={date} onChange={setDate} required />

        {GROUPS.map((group) => (
          <FormGroup key={group.title} title={group.title} subtitle={group.subtitle}>
            <div className={`grid gap-3 ${group.columns}`}>
              {(Object.entries(group.fields) as Array<[MeasureKey, string]>).map(([key, label]) => (
                <Field
                  key={key}
                  id={`field-${key}`}
                  label={label}
                  type="number"
                  step="0.1"
                  value={measures[key]}
                  onChange={(v) => setMeasures((prev) => ({ ...prev, [key]: v }))}
                />
              ))}
            </div>
            {"body_fat" in group.fields && hasBodyFat && (
              <div className="mt-3">
                <BodyFatMethodPicker
                  label="Méthode de mesure du Body Fat"
                  value={method}
                  onChange={setMethod}
                />
              </div>
            )}
          </FormGroup>
        ))}

        <Field label="Notes" textarea value={notes} onChange={setNotes} />
        <SubmitButton pending={add.isPending || update.isPending}>Enregistrer</SubmitButton>
      </form>
    </Sheet>
  );
}
