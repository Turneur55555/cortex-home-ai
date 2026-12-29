import { Facts } from "@/components/corps/Facts";
import { Sheet } from "@/components/shared/FormComponents";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import type { SanteFacts } from "@/hooks/useSanteFacts";
import { ADAPTIVE_TDEE_THRESHOLDS, type AdaptiveTdeeConfidence } from "@/lib/fitness/adaptiveTdee";
import { roundNeedsKcal } from "@/lib/fitness/tdee";
import { formatSignedKg } from "@/lib/fitness/weightLog";

const { ESTABLISHED } = ADAPTIVE_TDEE_THRESHOLDS;

const TRUST: Record<AdaptiveTdeeConfidence, string> = {
  low: "Peu de jours notés : ce chiffre bougera encore.",
  medium: "Assez de jours notés pour s'y fier à peu près.",
  high: "Assez de pesées et de repas notés pour s'y fier.",
};

const french = (value: number) => value.toLocaleString("fr-FR");
/** Au dixième de centaine : plus de précision serait inventée. */
const tens = (kcal: number | null) => (kcal === null ? "?" : french(Math.round(kcal / 10) * 10));
const percent = (share: number) => Math.round(share * 100);

/** « Ce que tu brûles » : de quoi le chiffre est fait, et ce que la balance en dit. */
export function NeedsSheet({
  energy: { tdee, calibration, observedTdee },
  onClose,
}: {
  energy: SanteFacts["energy"];
  onClose: () => void;
}) {
  const { bmr, neat, eat, tef } = tdee.components;
  const { adaptiveTdeeKcal: needs, appliedCorrectionKcal: correction } = calibration;
  const { weight, nutrition, window, observedTdeeKcal, confidence } = observedTdee;

  return (
    <Sheet title="Ce que tu brûles" onClose={onClose}>
      <p className="mb-2 font-card text-[46px] font-extrabold leading-[0.95] text-primary-glow">
        {needs === null ? "?" : `≈ ${french(roundNeedsKcal(needs))}`}
        <span className="ml-1.5 text-[22px] font-bold text-[#c3c3cf]">kcal par jour</span>
      </p>
      <Facts
        facts={[
          { label: "Au repos", detail: "Ton âge, ton poids, ta taille", value: tens(bmr) },
          { label: "En bougeant", detail: "Tes journées, en dehors du sport", value: tens(neat) },
          { label: "Au sport", detail: "La moyenne de tes séances du mois", value: tens(eat) },
          { label: "En digérant", detail: "Selon ce que tu manges", value: tens(tef) },
          ...(correction === 0
            ? []
            : [
                {
                  label: "Correction",
                  detail: "Ce que ta balance change au calcul",
                  value: `${correction > 0 ? "+" : "−"}${tens(Math.abs(correction))}`,
                },
              ]),
        ]}
      />
      {tdee.status === "incomplete" && (
        <p className={`mt-2 ${SOFT_TEXT}`}>
          Il manque de quoi tout calculer : complète « Mon profil » et pèse-toi.
        </p>
      )}

      <section aria-labelledby="balance" className="mt-6">
        <h3 id="balance" className="mb-1 text-[17px] font-extrabold tracking-tight">
          Ce que dit ta balance
        </h3>
        {observedTdeeKcal !== null && confidence !== null ? (
          <>
            <Facts
              facts={[
                {
                  label: "D'après tes repas et ton poids",
                  detail: `${weight.measurementCount} pesées en ${window.calendarDays} jours`,
                  value: `≈ ${french(roundNeedsKcal(observedTdeeKcal))}`,
                },
                {
                  label: "Jours notés",
                  detail:
                    nutrition.averageCalories !== null &&
                    `${french(Math.round(nutrition.averageCalories))} kcal en moyenne`,
                  value: `${percent(nutrition.coverage)} %`,
                },
                ...(weight.weeklyTrendKg === null
                  ? []
                  : [
                      {
                        label: "Ton poids",
                        detail: "par semaine",
                        value: `${formatSignedKg(weight.weeklyTrendKg)} kg`,
                      },
                    ]),
              ]}
            />
            <p className={`mt-2 ${SOFT_TEXT}`}>
              {TRUST[confidence]}{" "}
              {calibration.divergenceSuspected
                ? "Un tel écart vient souvent de repas oubliés ou d'eau : l'app corrige donc très peu."
                : "L'app ne corrige qu'en partie : un repas salé ou un oubli ne doit pas tout changer."}
            </p>
          </>
        ) : (
          <>
            <p className={SOFT_TEXT}>Pas encore assez de jours pour comparer. Il faut :</p>
            <Facts
              facts={[
                {
                  label: "Pesées",
                  detail: `sur ${ADAPTIVE_TDEE_THRESHOLDS.ANALYSIS_WINDOW_DAYS} jours`,
                  value: `${weight.measurementCount} sur ${ESTABLISHED.MIN_WEIGHT_MEASUREMENTS}`,
                },
                {
                  label: "Jours notés en entier",
                  value: `${percent(nutrition.coverage)} % sur ${percent(ESTABLISHED.MIN_NUTRITION_COVERAGE)} %`,
                },
              ]}
            />
          </>
        )}
      </section>
    </Sheet>
  );
}
