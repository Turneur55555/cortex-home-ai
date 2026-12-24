// Rendu d'une question Sensei selon son type ; les muscles ont leur propre champ (récupération).

import type { SenseiAnswerValue, SenseiQuestionSpec } from "@/lib/fitness/engines/types";
import type { MuscleId } from "@/lib/fitness/muscleMapping";
import type { MuscleRecovery } from "@/lib/fitness/recovery";
import { MuscleQuestionField } from "./MuscleQuestionField";

export function QuestionRenderer({
  question,
  value,
  onChange,
  recoveryMap,
}: {
  question: SenseiQuestionSpec;
  value: SenseiAnswerValue;
  onChange: (value: SenseiAnswerValue) => void;
  recoveryMap: Map<MuscleId, MuscleRecovery>;
}) {
  switch (question.type) {
    case "multi-choice":
      return (
        <MuscleQuestionField
          value={Array.isArray(value) ? value : []}
          onChange={onChange}
          recoveryMap={recoveryMap}
        />
      );

    case "single-choice":
      return (
        <div className="grid grid-cols-2 gap-2">
          {(question.options ?? []).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              className={
                "rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors " +
                (value === opt.value
                  ? "border-primary bg-primary/20 text-primary"
                  : "border-border bg-card text-muted-foreground")
              }
            >
              {opt.label}
            </button>
          ))}
        </div>
      );

    case "number":
      return (
        <input
          type="number"
          value={typeof value === "number" ? value : ""}
          onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
          className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-base outline-none focus:border-primary"
        />
      );
  }
}

/** Réponse lisible pour l'étape « Résumé » : le libellé de l'option, sinon la valeur brute. */
export function formatAnswerForSummary(
  question: SenseiQuestionSpec,
  value: SenseiAnswerValue,
): string {
  const values = Array.isArray(value) ? value : value == null || value === "" ? [] : [value];
  if (values.length === 0) return "—";
  return values
    .map((v) => question.options?.find((o) => o.value === v)?.label ?? String(v))
    .join(", ");
}

/** Un choix multiple exige au moins une sélection ; les autres types, une valeur. */
export function isAnswerValid(question: SenseiQuestionSpec, value: SenseiAnswerValue): boolean {
  if (question.type === "multi-choice") return Array.isArray(value) && value.length > 0;
  return value !== undefined && value !== "";
}
