import { KICKER, PLAIN_CARD, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import type { SanteFacts } from "@/hooks/useSanteFacts";
import { weeklyChangeKg } from "@/lib/fitness/calorieStrategy";
import { roundNeedsKcal } from "@/lib/fitness/tdee";
import { formatSignedKg } from "@/lib/fitness/weightLog";

const kcal = (value: number) => value.toLocaleString("fr-FR");

/** Ce que tu dépenses, ce que tu vises, et ce que l'écart donne par semaine. */
export function CaloriesCard({ facts, onComplete }: { facts: SanteFacts; onComplete: () => void }) {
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
        <button type="button" onClick={onComplete} className={`${SOFT_BUTTON} mt-3 w-full`}>
          Compléter
        </button>
      </section>
    );
  }
  // Arrondi au même endroit que le chiffre affiché : les deux nombres se vérifient de tête.
  const shownNeeds = roundNeedsKcal(needs);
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
                : `soit environ ${formatSignedKg(change!)} kg par semaine`}
            </p>
          </div>
        )}
      </div>
      <p className={`mt-3 border-t border-white/[0.09] pt-2.5 ${SOFT_TEXT}`}>
        {energy.observedTdee.observedTdeeKcal == null
          ? "C'est une estimation. Il faut deux pesées par semaine pour la vérifier."
          : "Calcul vérifié avec tes pesées et tes repas."}
      </p>
    </section>
  );
}
