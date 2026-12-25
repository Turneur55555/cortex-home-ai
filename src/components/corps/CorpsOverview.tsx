import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { WeighInEntry } from "@/components/corps/WeighInEntry";
import { WeightChart } from "@/components/corps/WeightChart";
import {
  KICKER,
  MAIN_BUTTON,
  NOTE_CARD,
  PLAIN_CARD,
  SOFT_BUTTON,
  SOFT_TEXT,
} from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useBodyMeasurements } from "@/hooks/useBodyTracking";
import { useLocalToday } from "@/hooks/useLocalToday";
import { useUpdatePhysicalGoalTargets } from "@/hooks/usePhysicalGoal";
import { useSanteFacts, type SanteFacts } from "@/hooks/useSanteFacts";
import { CORPS_TAB_KEYS, CORPS_TAB_LINKS } from "@/lib/fitness/corpsTabs";
import { weeklyChangeKg } from "@/lib/fitness/calorieStrategy";
import { STRENGTH_FLOOR_DATE } from "@/lib/fitness/rpg/strengthGroups";
import {
  conflictingTargetWeight,
  latestBodyFat,
  weighIns,
  weightAtBodyFat,
} from "@/lib/fitness/weightLog";

const kg = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const kcal = (value: number) => value.toLocaleString("fr-FR");
const signed = (value: number) => `${value < 0 ? "−" : "+"}${kg(Math.abs(value))}`;
const longDate = (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

/**
 * Corps en une page : ton poids, tes calories, ton objectif — trois réponses, aucun sigle (choix de
 * Nathan sur maquette, 25/12/2026). Les mesures, l'objectif et la santé détaillés restent à un toucher.
 */
export function CorpsOverview() {
  const facts = useSanteFacts();
  return (
    <div className="flex flex-col gap-3.5">
      <WeightCard />
      <CaloriesCard facts={facts} />
      <GoalCard facts={facts} />
      <nav aria-label="Le détail de Corps" className={`${PLAIN_CARD} py-1`}>
        {CORPS_TAB_KEYS.map((key) => (
          <Link
            key={key}
            to="/corps"
            search={{ onglet: key }}
            className="flex min-h-[56px] items-center gap-3 border-t border-white/[0.07] py-2 first:border-t-0"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">{CORPS_TAB_LINKS[key].title}</span>
              <span className="block text-xs text-[#a9a9b8]">{CORPS_TAB_LINKS[key].detail}</span>
            </span>
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[#a9a9b8]" />
          </Link>
        ))}
      </nav>
    </div>
  );
}

function WeightCard() {
  const today = useLocalToday();
  const { data, isLoading, isError } = useBodyMeasurements();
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
              {kg(last.weightKg)}{" "}
              <span className="text-sm font-semibold tracking-normal text-[#c3c3cf]">
                kg {last.date === today ? "aujourd'hui" : `le ${longDate(last.date)}`}
              </span>
            </p>
          ) : (
            <p className={`mt-2 ${SOFT_TEXT}`}>
              {isError ? "Tes mesures ne se chargent pas." : "Aucune pesée pour l'instant."}
            </p>
          )}
        </div>
        {last && !weighing && (
          <button type="button" onClick={() => setWeighing(true)} className={MAIN_BUTTON}>
            Me peser
          </button>
        )}
        {!last && !isError && (
          <Link to="/corps" search={{ onglet: "mesures" }} className={MAIN_BUTTON}>
            Me peser
          </Link>
        )}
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

function CaloriesCard({ facts }: { facts: SanteFacts }) {
  const { energy, calories, profile, loading } = facts;
  const needs = energy.calibration.adaptiveTdeeKcal ?? energy.tdee.totalKcal;
  if (loading.profile || loading.workouts || loading.body) {
    return <Skeleton className="h-40 w-full rounded-3xl" aria-busy="true" />;
  }
  if (needs == null) {
    return (
      <section aria-label="Tes calories" className={PLAIN_CARD}>
        <p className={KICKER}>Tes calories</p>
        <p className={`mt-2 ${SOFT_TEXT}`}>
          {profile.incomplete
            ? "Il manque ton âge ou ton sexe pour estimer ce que tu dépenses."
            : "Il manque ton niveau d'activité, ta taille ou une pesée pour estimer ta dépense."}
        </p>
        <Link to="/corps" search={{ onglet: "sante" }} className={`${SOFT_BUTTON} mt-3 w-full`}>
          Compléter
        </Link>
      </section>
    );
  }
  // Arrondi au même endroit que le chiffre affiché : les deux nombres se vérifient de tête.
  const shownNeeds = Math.round(needs / 50) * 50;
  const change = calories.goal != null ? weeklyChangeKg(calories.goal, shownNeeds) : null;
  return (
    <section aria-label="Tes calories" className={PLAIN_CARD}>
      <p className={KICKER}>Tes calories</p>
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        <div>
          <p className="text-[25px] font-extrabold leading-none tracking-tight">
            ≈ {kcal(shownNeeds)}
          </p>
          <p className={`mt-1 ${SOFT_TEXT}`}>dépensées par jour, sport compris</p>
        </div>
        {calories.goal != null && (
          <div>
            <p className="text-[25px] font-extrabold leading-none tracking-tight">
              {kcal(calories.goal)}
            </p>
            <p className={`mt-1 ${SOFT_TEXT}`}>
              visées par jour,{" "}
              {change === 0
                ? "de quoi rester stable"
                : `soit environ ${signed(change!)} kg par semaine`}
            </p>
          </div>
        )}
      </div>
      <p className={`mt-3 border-t border-white/[0.09] pt-2.5 ${SOFT_TEXT}`}>
        {energy.observedTdee.observedTdeeKcal == null
          ? "C'est une estimation. Une pesée par semaine suffit pour vérifier ce calcul."
          : "Calcul vérifié avec tes pesées et tes repas."}
      </p>
    </section>
  );
}

function GoalCard({ facts }: { facts: SanteFacts }) {
  const update = useUpdatePhysicalGoalTargets();
  const today = useLocalToday();
  const { data: measures } = useBodyMeasurements();
  const goal = facts.physicalGoal;
  if (!goal || goal.targetWeightKg == null) return null;

  const { id, targetWeightKg, targetBodyFatPercent } = goal;
  const better = conflictingTargetWeight({
    targetWeightKg,
    targetBodyFatPercent,
    projectedWeightKg:
      goal.bodyFatProjection.projectedWeightAtTargetBFKg ??
      weightAtBodyFat(latestBodyFat(measures ?? [], today), targetBodyFatPercent),
  });

  if (better === null) {
    const current = facts.trendWeightKg;
    const left =
      current != null ? Math.abs(Math.round((current - targetWeightKg) * 10) / 10) : null;
    return (
      <section aria-label="Ton objectif" className={PLAIN_CARD}>
        <p className={KICKER}>Ton objectif</p>
        <p className="mt-2 text-base font-bold">
          {kg(targetWeightKg)} kg
          {targetBodyFatPercent != null && `, ${kg(targetBodyFatPercent)} % de masse grasse`}
        </p>
        {left !== null && (
          <p className={SOFT_TEXT}>
            {left === 0 ? "Tu y es." : `Encore ${kg(left)} kg, d'après ta dernière pesée.`}
          </p>
        )}
      </section>
    );
  }

  const choose = (
    targets: { targetWeightKg: number; targetBodyFatPercent: number | null },
    done: string,
  ) =>
    update.mutate(
      { id, ...targets },
      {
        onSuccess: () =>
          toast.success(done, {
            action: {
              label: "Annuler",
              onClick: () => update.mutate({ id, targetWeightKg, targetBodyFatPercent }),
            },
            duration: 8000,
          }),
      },
    );
  const fat = `${kg(targetBodyFatPercent!)} %`;
  return (
    <section aria-label="Objectif à revoir" className={NOTE_CARD}>
      <p className={KICKER}>Objectif à revoir</p>
      <h2 className="mt-2 text-base font-bold leading-snug">
        {kg(targetWeightKg)} kg et {fat} de masse grasse ne vont pas ensemble
      </h2>
      <p className={`mt-0.5 ${SOFT_TEXT}`}>
        Avec ton muscle d'aujourd'hui, {fat} correspond à environ {kg(better)} kg.
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={update.isPending}
          onClick={() =>
            choose(
              { targetWeightKg: better, targetBodyFatPercent },
              `Objectif : ${kg(better)} kg et ${fat}`,
            )
          }
          className={`${MAIN_BUTTON} flex-[1.25]`}
        >
          Viser {kg(better)} kg
        </button>
        <button
          type="button"
          disabled={update.isPending}
          onClick={() =>
            choose(
              { targetWeightKg, targetBodyFatPercent: null },
              `Objectif : ${kg(targetWeightKg)} kg, sans cible de masse grasse`,
            )
          }
          className={`${SOFT_BUTTON} flex-1`}
        >
          Garder {kg(targetWeightKg)} kg
        </button>
      </div>
    </section>
  );
}
