import { useState } from "react";
import { shortDate } from "@/components/corps/chartAxis";
import { Facts } from "@/components/corps/Facts";
import { DailyActivityEntrySheet } from "@/components/fitness/DailyActivityEntrySheet";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import type { SanteFacts } from "@/hooks/useSanteFacts";

const RECOVERY_LABELS = {
  reduced: "Réduite",
  recovered: "Favorable",
  normal: "Normale",
} as const;

const french = (value: number) => value.toLocaleString("fr-FR");

/** Le pouls au repos, les pas, et ce qu'ils disent de ta récupération. */
export function ActivitySheet({
  open,
  facts: { activity },
  onClose,
}: {
  open: boolean;
  facts: SanteFacts;
  onClose: () => void;
}) {
  const [noting, setNoting] = useState(false);
  const { latest, week, recovery } = activity;
  const date = latest ? shortDate(latest.date) : null;
  const facts = [
    {
      label: "Pouls au repos",
      value: latest?.restingHr && `${latest.restingHr.value} bpm`,
      detail: date,
    },
    {
      label: "Variabilité du pouls",
      value: latest?.hrvMs && `${latest.hrvMs.value} ms`,
      detail: date,
    },
    { label: "Pas", value: latest?.steps && french(latest.steps.value), detail: date },
    { label: "Séances", value: String(week.sessionCount), detail: "7 derniers jours" },
    {
      label: "Brûlées à la salle",
      value: week.caloriesBurned ? `${french(week.caloriesBurned)} kcal` : null,
      detail: "7 derniers jours",
    },
    {
      label: "Récupération",
      value: recovery.status === "insufficient_data" ? null : RECOVERY_LABELS[recovery.status],
      detail: "ton pouls contre ta moyenne",
    },
  ].filter(({ value }) => value !== null && value !== undefined);

  return (
    <>
      <DragSheet open={open} title="Pouls et pas" onClose={onClose}>
        <Facts facts={facts} />
        <button
          type="button"
          onClick={() => setNoting(true)}
          className={`${MAIN_BUTTON} mt-4 w-full`}
        >
          Noter ceux d'aujourd'hui
        </button>
        <p className={`mb-4 mt-3 ${SOFT_TEXT}`}>
          Sans montre, un relevé de temps en temps suffit. Avec Apple Santé, importe ton fichier
          depuis les Réglages.
        </p>
      </DragSheet>
      {noting && <DailyActivityEntrySheet onClose={() => setNoting(false)} />}
    </>
  );
}
