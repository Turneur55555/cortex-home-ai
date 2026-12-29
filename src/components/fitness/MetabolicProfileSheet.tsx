import { useState, type FormEvent } from "react";
import { Segmented } from "@/components/fitness/GoalPickers";
import { Field, Sheet, SubmitButton } from "@/components/shared/FormComponents";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import { useUpsertMetabolicProfile } from "@/hooks/useMetabolicProfile";
import type { SanteFacts } from "@/hooks/useSanteFacts";
import { useUserPreferences } from "@/hooks/useUserPreferences";
import {
  HEIGHT_CM,
  isValidMetabolicAge,
  parseHeightCm,
  type BiologicalSex,
} from "@/lib/fitness/metabolism";
import { NEAT_ACTIVITY_LEVEL_OPTIONS } from "@/lib/fitness/neat";
import { formatWeightKg } from "@/lib/fitness/weightLog";
import { cn } from "@/lib/utils";

const SEXES: Record<BiologicalSex, string> = { homme: "Homme", femme: "Femme" };

/** « Mon profil » : ce qu'il faut, avec le poids, pour estimer ce que tu brûles. */
export function MetabolicProfileSheet({
  current,
  onClose,
}: {
  current: SanteFacts["profile"];
  onClose: () => void;
}) {
  const upsert = useUpsertMetabolicProfile();
  const { update } = useUserPreferences();
  const [sex, setSex] = useState<BiologicalSex>(current.sex ?? "homme");
  const [age, setAge] = useState(current.age === null ? "" : String(current.age));
  const [height, setHeight] = useState(
    current.heightCm === null ? "" : formatWeightKg(current.heightCm),
  );
  const [activityLevel, setActivityLevel] = useState(current.activityLevel);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const years = Number(age);
    const heightCm = parseHeightCm(height);
    if (age.trim() === "" || !isValidMetabolicAge(years)) {
      setProblem("Indique ton âge, en années.");
      return;
    }
    if (heightCm === null) {
      setProblem(`Indique une taille entre ${HEIGHT_CM.min} et ${HEIGHT_CM.max} cm.`);
      return;
    }
    if (heightCm !== current.heightCm) await update({ height_cm: heightCm });
    await upsert.mutateAsync({ sex, age: years, activityLevel });
    onClose();
  };
  const edit = (set: (text: string) => void) => (text: string) => {
    set(text);
    setProblem(null);
  };

  return (
    <Sheet title="Mon profil" onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-4">
        <p className={SOFT_TEXT}>Avec ton poids, l'app en déduit ce que tu brûles.</p>
        <Segmented options={SEXES} value={sex} onChange={setSex} />
        <div className="grid grid-cols-2 gap-3">
          <Field
            id="profil-age"
            label="Âge"
            inputMode="numeric"
            value={age}
            onChange={edit(setAge)}
          />
          <Field
            id="profil-taille"
            label="Taille (cm)"
            inputMode="decimal"
            value={height}
            onChange={edit(setHeight)}
          />
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[13px] text-[#c3c3cf]">
            Tes journées, en dehors du sport
          </legend>
          <div className="flex flex-col gap-2">
            {NEAT_ACTIVITY_LEVEL_OPTIONS.map(({ value, label, description }) => (
              <button
                key={value}
                type="button"
                aria-pressed={activityLevel === value}
                onClick={() => setActivityLevel(value)}
                className={cn(
                  "min-h-[58px] rounded-2xl border px-3.5 py-2 text-left active:scale-[0.99]",
                  activityLevel === value
                    ? "border-primary-glow/60 bg-primary/15"
                    : "border-white/10",
                )}
              >
                <span className="block text-[14.5px] font-bold">{label}</span>
                <span className="block text-[12.5px] leading-snug text-[#a3a3b3]">
                  {description}
                </span>
              </button>
            ))}
          </div>
        </fieldset>
        {problem && (
          <p role="alert" className="text-[13px] text-destructive">
            {problem}
          </p>
        )}
        <SubmitButton pending={upsert.isPending}>Enregistrer</SubmitButton>
      </form>
    </Sheet>
  );
}
