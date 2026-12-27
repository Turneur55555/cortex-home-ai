import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { longDate } from "@/components/corps/chartAxis";
import { WeighInEntry } from "@/components/corps/WeighInEntry";
import { WeightChart } from "@/components/corps/WeightChart";
import { KICKER, MAIN_BUTTON, PLAIN_CARD, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useBodyMeasurements } from "@/hooks/useBodyTracking";
import { useLocalToday } from "@/hooks/useLocalToday";
import { STRENGTH_FLOOR_DATE } from "@/lib/fitness/rpg/strengthGroups";
import { formatWeightKg, weighIns } from "@/lib/fitness/weightLog";

/** « Ton poids » : ce que montre Profil tant qu'aucun objectif ne donne de cap. */
export function WeightCard() {
  const today = useLocalToday();
  const { data, isLoading } = useBodyMeasurements();
  const [weighing, setWeighing] = useState(false);
  const all = useMemo(() => weighIns(data ?? []), [data]);
  const last = all.at(-1);

  if (isLoading) return <Skeleton className="h-60 w-full rounded-3xl" aria-busy="true" />;
  return (
    <section aria-label="Ton poids" className={PLAIN_CARD}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={KICKER}>Ton poids</p>
          {last ? (
            <p className="mt-2 text-[30px] font-extrabold leading-none tracking-tight">
              {formatWeightKg(last.weightKg)}{" "}
              <span className="text-sm font-semibold tracking-normal text-[#c3c3cf]">
                kg {last.date === today ? "aujourd'hui" : `le ${longDate(last.date)}`}
              </span>
            </p>
          ) : (
            <p className={`mt-2 ${SOFT_TEXT}`}>
              {data === undefined
                ? "Tes mesures ne se chargent pas. Vérifie ta connexion."
                : "Aucune pesée pour l'instant."}
            </p>
          )}
        </div>
        {last && !weighing && (
          <button type="button" onClick={() => setWeighing(true)} className={MAIN_BUTTON}>
            Me peser
          </button>
        )}
        {!last && data !== undefined && <FirstWeighIn />}
      </div>
      {last && weighing && (
        <div className="mt-3 flex justify-end">
          <WeighInEntry
            lastWeightKg={last.weightKg}
            today={today}
            onSaved={() => setWeighing(false)}
          />
        </div>
      )}
      <WeightChart points={all.filter((p) => p.date >= STRENGTH_FLOOR_DATE)} today={today} />
    </section>
  );
}

/** Sans pesée d'où partir, la première se saisit avec les autres mesures. */
export function FirstWeighIn() {
  return (
    <Link
      to="/corps"
      search={{ onglet: "mesures" }}
      className={`${MAIN_BUTTON} shrink-0 whitespace-nowrap`}
    >
      Me peser
    </Link>
  );
}
