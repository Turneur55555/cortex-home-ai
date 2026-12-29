import { useState, type FormEvent } from "react";
import { Field, Sheet, SubmitButton } from "@/components/shared/FormComponents";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import { useUpsertManualDailyActivity } from "@/hooks/useDailyActivity";
import { localDateYMD } from "@/lib/dates";

/** Bornes de `daily_activity` en base : au-delà, une faute de frappe. */
const FIELDS = [
  { key: "restingHr", label: "Pouls au repos (bpm)", max: 250 },
  { key: "steps", label: "Pas", max: 200_000 },
  { key: "hrvMs", label: "Variabilité du pouls (ms)", max: 300 },
] as const;
type Key = (typeof FIELDS)[number]["key"];

/** Le pouls et les pas du jour, lus sur une montre ou un téléphone. L'app n'en estime aucun. */
export function DailyActivityEntrySheet({ onClose }: { onClose: () => void }) {
  const upsert = useUpsertManualDailyActivity();
  const [texts, setTexts] = useState<Partial<Record<Key, string>>>({});
  const typed = FIELDS.filter(({ key }) => texts[key]?.trim());
  const wrong = typed.find(({ key, max }) => {
    const value = Number(texts[key]);
    return !Number.isInteger(value) || value <= 0 || value > max;
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    upsert.mutate(
      {
        date: localDateYMD(),
        ...Object.fromEntries(typed.map(({ key }) => [key, Number(texts[key])])),
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Sheet title="Aujourd'hui" onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-4">
        <p className={SOFT_TEXT}>Remplis ce que tu connais, laisse le reste vide.</p>
        {FIELDS.map(({ key, label }) => (
          <Field
            key={key}
            id={`activite-${key}`}
            label={label}
            inputMode="numeric"
            value={texts[key] ?? ""}
            onChange={(text) => setTexts((known) => ({ ...known, [key]: text }))}
          />
        ))}
        {wrong && (
          <p role="alert" className="text-[13px] text-destructive">
            {wrong.label} : un nombre entier, {wrong.max.toLocaleString("fr-FR")} au maximum.
          </p>
        )}
        <SubmitButton
          pending={upsert.isPending}
          disabled={typed.length === 0 || wrong !== undefined}
        >
          Enregistrer
        </SubmitButton>
      </form>
    </Sheet>
  );
}
