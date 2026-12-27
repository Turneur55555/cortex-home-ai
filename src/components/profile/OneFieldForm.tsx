import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { MAIN_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";

/**
 * Un champ, une vérification, un bouton : le contenu des petits panneaux de Réglages. Monté à chaque
 * ouverture du panneau, il repart donc de la valeur connue.
 */
export function OneFieldForm({
  label,
  initial = "",
  action = "Enregistrer",
  check,
  onSave,
  ...input
}: {
  label: string;
  initial?: string;
  action?: string;
  /** Ce qui ne va pas dans la saisie, ou `null`. */
  check: (text: string) => string | null;
  /** Ce qui a échoué, ou rien. */
  onSave: (text: string) => Promise<string | void>;
} & Pick<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "inputMode" | "maxLength" | "placeholder" | "autoComplete"
>) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = text.trim();
    const problem = check(value);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      setError((await onSave(value)) ?? null);
    } catch {
      setError("Pas enregistré : vérifie ta connexion.");
    } finally {
      setSaving(false);
    }
  };

  return (
    // `noValidate` : le navigateur répondrait en anglais, avec sa propre bulle.
    <form noValidate onSubmit={submit} className="pb-4">
      <label className="block">
        <span className={SOFT_TEXT}>{label}</span>
        <input
          {...input}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          className="mt-1.5 h-12 w-full rounded-2xl border border-white/10 bg-white/[0.05] px-4 text-base font-semibold outline-none focus:border-primary/60"
        />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-destructive">
          {error}
        </p>
      )}
      <button type="submit" disabled={saving} className={`${MAIN_BUTTON} mt-4 w-full`}>
        {action}
      </button>
    </form>
  );
}
