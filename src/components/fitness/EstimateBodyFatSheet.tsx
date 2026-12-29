import { useState, type FormEvent } from "react";
import { Facts } from "@/components/corps/Facts";
import { Field, Sheet, SubmitButton } from "@/components/shared/FormComponents";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import { useAddBodyMeasurement } from "@/hooks/useBodyTracking";
import { localDateYMD } from "@/lib/dates";
import { computeFatMass, computeLeanMass } from "@/lib/fitness/bodyComposition";
import { estimateBodyFatFromMeasurements } from "@/lib/fitness/bodyFatMeasurements";
import { MEASURES, parseMeasureOf } from "@/lib/fitness/bodyMeasures";
import type { BiologicalSex } from "@/lib/fitness/metabolism";
import { formatWeightKg } from "@/lib/fitness/weightLog";

/** Les tours que demande la formule (US Navy) : les hanches seulement pour une femme. */
const FIELDS = ["waist", "neck", "hips"] as const;
type TapeText = Record<(typeof FIELDS)[number] | "weight", string>;

/** La masse grasse calculée au mètre, avec la taille et le sexe déjà connus. */
export function EstimateBodyFatSheet({
  sex,
  heightCm,
  latestWeightKg,
  onClose,
}: {
  sex: BiologicalSex;
  heightCm: number;
  latestWeightKg: number | null;
  onClose: () => void;
}) {
  const add = useAddBodyMeasurement();
  const today = localDateYMD();
  const [date, setDate] = useState(today);
  const [text, setText] = useState<TapeText>({
    waist: "",
    neck: "",
    hips: "",
    weight: latestWeightKg === null ? "" : formatWeightKg(latestWeightKg),
  });
  const fields = FIELDS.filter((field) => field !== "hips" || sex === "femme");
  const valueOf = (field: keyof TapeText) => parseMeasureOf(field, text[field]);
  const weightKg = valueOf("weight");
  const estimate = estimateBodyFatFromMeasurements({
    sex,
    heightCm,
    waistCm: valueOf("waist"),
    neckCm: valueOf("neck"),
    hipCm: sex === "femme" ? valueOf("hips") : null,
  });
  const percent = estimate.bodyFatPercent;
  const edit = (field: keyof TapeText) => (value: string) =>
    setText((known) => ({ ...known, [field]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (percent === null) return;
    add.mutate(
      {
        date,
        weight: weightKg,
        waist: valueOf("waist"),
        neck: valueOf("neck"),
        hips: sex === "femme" ? valueOf("hips") : null,
        body_fat: percent,
        body_fat_method: "measurements",
        body_fat_formula: estimate.formula,
        body_fat_height_cm: heightCm,
        body_fat_sex: sex,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Sheet title="Au mètre" onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {fields.map((field) => (
            <Field
              key={field}
              id={`metre-${field}`}
              label={`Tour de ${MEASURES[field].label.toLowerCase()} (cm)`}
              inputMode="decimal"
              value={text[field]}
              onChange={edit(field)}
            />
          ))}
          <Field
            id="metre-poids"
            label="Poids ce jour-là (kg)"
            inputMode="decimal"
            value={text.weight}
            onChange={edit("weight")}
          />
          <Field
            id="metre-date"
            label="Date"
            type="date"
            value={date}
            max={today}
            onChange={setDate}
            required
          />
        </div>
        <ul className={SOFT_TEXT}>
          {fields.map((field) => (
            <li key={field} className="mt-1 first:mt-0">
              <b className="text-foreground">{MEASURES[field].label} :</b>{" "}
              {MEASURES[field].hint.charAt(0).toLowerCase() + MEASURES[field].hint.slice(1)}
            </li>
          ))}
        </ul>
        {percent !== null ? (
          <div className="rounded-2xl bg-white/[0.05] p-3.5">
            <p className="font-card text-[46px] font-extrabold leading-[0.95] text-primary-glow">
              ≈ {formatWeightKg(percent)} %
            </p>
            <p className={`mt-1.5 ${SOFT_TEXT}`}>À 3 ou 4 points près.</p>
            {weightKg !== null && (
              <Facts
                facts={[
                  {
                    label: "Gras",
                    value: `${formatWeightKg(computeFatMass(weightKg, percent)!)} kg`,
                  },
                  {
                    label: "Le reste",
                    detail: "Muscle, os, eau",
                    value: `${formatWeightKg(computeLeanMass(weightKg, percent)!)} kg`,
                  },
                ]}
              />
            )}
          </div>
        ) : (
          estimate.status === "invalid_measurements" && (
            <p role="alert" className="text-[13px] leading-snug text-warning">
              {estimate.warnings[0]}
            </p>
          )
        )}
        <SubmitButton pending={add.isPending} disabled={percent === null}>
          Enregistrer
        </SubmitButton>
      </form>
    </Sheet>
  );
}
