import { useState, type ReactNode } from "react";
import { Scale } from "lucide-react";
import { CapChart } from "@/components/corps/CapChart";
import { longDate } from "@/components/corps/chartAxis";
import { FirstWeighIn, WeightCard } from "@/components/corps/WeightCard";
import { WeighInEntry } from "@/components/corps/WeighInEntry";
import { KICKER, MAIN_BUTTON, PLAIN_CARD, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import type { useGoalCap } from "@/hooks/useGoalCap";
import type { Cap } from "@/lib/fitness/goalCap";
import { relativeDaysLabel } from "@/lib/fitness/todayCard";
import { formatSignedKg, formatWeightKg } from "@/lib/fitness/weightLog";

/**
 * « Ton cap » : ce que tes calories visées devaient donner, contre ta balance (choix de Nathan sur
 * maquette, 27/12/2026). La règle vit dans `lib/fitness/goalCap.ts`. Sans objectif, ou quand les pesées
 * ne se lisent pas, la carte du poids prend sa place.
 */
export function CapCard({
  cap,
  loading,
  failed,
  lastWeighIn,
  today,
}: ReturnType<typeof useGoalCap>) {
  const [weighing, setWeighing] = useState(false);
  if (loading) return <Skeleton className="h-[254px] w-full rounded-3xl" aria-busy="true" />;
  if (!cap || failed) return <WeightCard />;

  const { status, real } = cap;
  const late = status === "stale" && !weighing;
  return (
    <section aria-label="Ton cap" className={PLAIN_CARD}>
      <p className={KICKER}>Ton cap, depuis le {longDate(cap.startDate)}</p>
      {!lastWeighIn && (
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className={SOFT_TEXT}>
            Pèse-toi une première fois : ton cap se mesure à partir de là.
          </p>
          <FirstWeighIn />
        </div>
      )}
      {lastWeighIn && (
        <div className="mt-2.5 grid grid-cols-[1fr_1fr_44px] gap-2.5">
          {status === "early" ? <Pace cap={cap} /> : <Plan cap={cap} />}
          {status === "early" ? (
            <Figure value={cap.daysLeft === 1 ? "Demain" : `${cap.daysLeft} jours`}>
              {cap.daysLeft === 1 ? "ton premier bilan" : "avant ton premier bilan"}
            </Figure>
          ) : status === "ready" && real ? (
            <Figure value={`${formatSignedKg(real.changeKg)} kg`} strong>
              sur ta balance
            </Figure>
          ) : (
            <Figure value={`${formatWeightKg(lastWeighIn.weightKg)} kg`}>
              pesé {relativeDaysLabel(lastWeighIn.date, today)}
            </Figure>
          )}
          {!weighing && !late && (
            <button
              type="button"
              aria-label="Me peser"
              onClick={() => setWeighing(true)}
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.09]"
            >
              <Scale aria-hidden className="h-[18px] w-[18px]" />
            </button>
          )}
        </div>
      )}
      {lastWeighIn && late && (
        <button
          type="button"
          onClick={() => setWeighing(true)}
          className={`${MAIN_BUTTON} mt-3 w-full`}
        >
          Me peser
        </button>
      )}
      {lastWeighIn && weighing && (
        <div className="mt-3 flex justify-end">
          <WeighInEntry
            lastWeightKg={lastWeighIn.weightKg}
            today={today}
            onSaved={() => setWeighing(false)}
          />
        </div>
      )}
      {(status === "ready" || status === "stale") && <CapChart cap={cap} today={today} />}
    </section>
  );
}

/** Le prévu depuis le départ. Une estimation : au-delà de 3 kg, la décimale n'apprend rien. */
function Plan({ cap: { planned } }: { cap: Cap }) {
  if (!planned) return <MissingPlan />;
  const { changeKg, basis, kcal } = planned;
  const shown = Math.abs(changeKg) >= 3 ? Math.round(changeKg) : changeKg;
  const verb = Math.abs(shown) >= 2 ? "prévus" : "prévu";
  return (
    <Figure value={`${formatSignedKg(shown)} kg`} muted>
      {basis === "pace"
        ? `${verb} à ton rythme`
        : kcal === null
          ? `${verb} avec tes calories visées`
          : `${verb} à ${kcal.toLocaleString("fr-FR")} kcal`}
    </Figure>
  );
}

function Pace({ cap: { weeklyKg } }: { cap: Cap }) {
  if (weeklyKg === null) return <MissingPlan />;
  return (
    <Figure value={`${formatSignedKg(weeklyKg)} kg`} muted>
      prévu par semaine
    </Figure>
  );
}

const MissingPlan = () => (
  <Figure value="?" muted>
    prévu : complète tes calories dans Santé
  </Figure>
);

function Figure({
  value,
  strong = false,
  muted = false,
  children,
}: {
  value: string;
  strong?: boolean;
  muted?: boolean;
  children: ReactNode;
}) {
  const color = strong ? "text-primary-glow" : muted ? "text-[#c3c3cf]" : "";
  return (
    <div className="min-w-0">
      <p
        className={`whitespace-nowrap text-[32px] font-extrabold leading-none tracking-tight ${color}`}
      >
        {value}
      </p>
      <p className={`mt-1.5 ${SOFT_TEXT}`}>{children}</p>
    </div>
  );
}
