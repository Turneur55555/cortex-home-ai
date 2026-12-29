import { useState, type FormEvent } from "react";
import { BodyFatMethodPicker } from "@/components/fitness/BodyMeasurementSheet";
import { Field, SubmitButton } from "@/components/shared/FormComponents";
import { useAddBodyMeasurement } from "@/hooks/useBodyTracking";
import { resolveBodyFatMethod, type BodyFatMethod } from "@/lib/fitness/bodyComposition";
import { MEASURES, parseMeasureOf, type MeasureField } from "@/lib/fitness/bodyMeasures";
import { formatWeightKg, parseWeightKg, type DatedValue } from "@/lib/fitness/weightLog";

/** Noter une mesure, aujourd'hui ou à une autre date. La masse grasse demande sa méthode et le poids. */
export function MeasureForm({
  field,
  last,
  today,
  lastWeightKg = null,
  onSaved,
}: {
  field: MeasureField;
  last: DatedValue | null;
  today: string;
  /** Pour la masse grasse : le poids du jour, prérempli avec la dernière pesée. */
  lastWeightKg?: number | null;
  onSaved?: () => void;
}) {
  const add = useAddBodyMeasurement();
  const { label, unit, min, max } = MEASURES[field];
  const isFat = field === "body_fat";
  const [text, setText] = useState("");
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState<BodyFatMethod | null>(null);
  const [weight, setWeight] = useState(lastWeightKg === null ? "" : formatWeightKg(lastWeightKg));
  const [problem, setProblem] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = parseMeasureOf(field, text);
    if (value === null) {
      setProblem(`Indique une valeur entre ${min} et ${max} ${unit}.`);
      return;
    }
    add.mutate(
      {
        date,
        [field]: value,
        ...(isFat && {
          body_fat_method: resolveBodyFatMethod(method, true),
          weight: parseWeightKg(weight),
        }),
      },
      {
        onSuccess: () => {
          setText("");
          onSaved?.();
        },
      },
    );
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field
          id={`mesure-${field}`}
          label={`${label} (${unit})`}
          inputMode="decimal"
          value={text}
          placeholder={last ? formatWeightKg(last.value) : undefined}
          onChange={(next) => {
            setText(next);
            setProblem(null);
          }}
        />
        <Field
          id={`date-${field}`}
          label="Date"
          type="date"
          value={date}
          max={today}
          onChange={setDate}
          required
        />
      </div>
      {isFat && (
        <>
          <Field
            id="poids-ce-jour"
            label="Poids ce jour-là (kg)"
            inputMode="decimal"
            value={weight}
            onChange={setWeight}
          />
          <BodyFatMethodPicker label="Mesurée avec" value={method} onChange={setMethod} />
        </>
      )}
      {problem && (
        <p role="alert" className="text-[13px] text-destructive">
          {problem}
        </p>
      )}
      <SubmitButton pending={add.isPending}>Enregistrer</SubmitButton>
    </form>
  );
}
