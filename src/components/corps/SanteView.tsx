import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  Battery,
  Beef,
  Flame,
  Footprints,
  Gauge,
  HeartPulse,
  Lock,
  Ruler,
  Scale,
  Scan,
  Sparkles,
  Timer,
  TrendingUp,
  Unlock,
  Wheat,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { CaloriesCard } from "@/components/corps/CaloriesCard";
import { DailyActivityEntrySheet } from "@/components/fitness/DailyActivityEntrySheet";
import { GOAL_LABELS, RatePicker, Segmented } from "@/components/fitness/GoalPickers";
import { InsufficientDataTile } from "@/components/fitness/InsufficientDataTile";
import { MetabolicAnalysisSheet } from "@/components/fitness/MetabolicAnalysisSheet";
import { MetabolicProfileSheet } from "@/components/fitness/MetabolicProfileSheet";
import { PhysicalGoalSheet } from "@/components/fitness/PhysicalGoalSheet";
import { StatTile } from "@/components/fitness/StatTile";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useLastAdjustment,
  useUpdateCalorieStrategyPreference,
  useUpdateMacroStrategyPreference,
} from "@/hooks/useNutritionGoals";
import { useNutritionHealthInsight } from "@/hooks/useNutritionHealthInsight";
import {
  useCancelPhysicalGoal,
  useCompletePhysicalGoal,
  useUpdatePhysicalGoalRate,
} from "@/hooks/usePhysicalGoal";
import { useSanteFacts, type SanteFacts } from "@/hooks/useSanteFacts";
import { computeFatMass, CONFIDENCE_LABELS } from "@/lib/fitness/bodyComposition";
import type { SelectedBodyComposition } from "@/lib/fitness/bodyCompositionForNutrition";
import {
  rateDefinition,
  type CalorieStrategyGoal,
  type CalorieStrategyMode,
} from "@/lib/fitness/calorieStrategy";
import { describeCortexBodyFatSources } from "@/lib/fitness/cortexBodyFat";
import { isFurtherThanStart, type GoalProgressState } from "@/lib/fitness/goalProgress";
import { buildMetabolicAnalysis } from "@/lib/fitness/metabolicAnalysis";
import { bmiCategory } from "@/lib/fitness/metabolism";
import { formatWeightKg } from "@/lib/fitness/weightLog";

const BMI_LABELS: Record<ReturnType<typeof bmiCategory>, string> = {
  insuffisance: "Insuffisance pondérale",
  normal: "Corpulence normale",
  surpoids: "Surpoids",
  obesite: "Obésité",
};

/** Vocabulaire neutre, jamais culpabilisant. */
const GOAL_PROGRESS_LABELS: Record<GoalProgressState, string> = {
  insufficient_data: "Pas encore assez de données",
  on_track: "Conforme",
  ahead: "En avance",
  behind: "À ajuster",
  maintaining: "Stable",
};

const CALIBRATION_CAPTIONS = {
  adapted: "Basé sur ton historique",
  calibrating: "Calibration en cours",
  model_only: "Modèle initial",
};

const RECOVERY_LABELS = { reduced: "Réduite", recovered: "Favorable", normal: "Normale" };

const CARD =
  "rounded-2xl border border-white/5 bg-gradient-to-b from-card/95 to-card/70 p-4 shadow-card";
const LABEL = "text-[10px] uppercase tracking-wider text-muted-foreground";
const NOTE = "text-[11px] leading-relaxed text-muted-foreground";
const PILL =
  "shrink-0 rounded-full border border-white/8 bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-foreground transition-colors hover:border-primary/30";
const NO_ENTRY = { reason: "Aucune donnée saisie" };

/** « 73,9 », « 2457 », « 15 035 » : virgule décimale, milliers séparés à partir de dix mille. */
const french = (value: number) =>
  value.toLocaleString("fr-FR", { maximumFractionDigits: 2, useGrouping: value >= 10_000 });
/** « +50 », « −0,55 » : virgule décimale, vrai signe moins. */
const signed = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}${french(Math.abs(value))}`;

type SheetName = "profile" | "analysis" | "goal" | "activity";
type Open = (sheet: SheetName) => void;

/**
 * La page « Santé nutritionnelle », en deux onglets de l'écran Corps : `objectif` montre le seul
 * objectif physique, `sante` tout le reste. Les deux partagent les mêmes calculs (`useSanteFacts`).
 */
export function SanteView({ part }: { part: "objectif" | "sante" }) {
  const facts = useSanteFacts();
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const close = () => setSheet(null);
  const { profile, energy, activity } = facts;

  return (
    <div className="relative flex flex-col pb-28">
      {part === "objectif" ? (
        <PhysicalGoalSection facts={facts} open={setSheet} />
      ) : (
        <>
          <div className="mb-6">
            <CaloriesCard facts={facts} onComplete={() => setSheet("profile")} />
          </div>
          <Summary facts={facts} />
          <BodySection facts={facts} />
          <MetabolismSection facts={facts} open={setSheet} />
          <CalorieSection facts={facts} />
          <MacroSection facts={facts} />
          <NutritionSection facts={facts} />
          <ActivitySections facts={facts} open={setSheet} />
          <InsightSection facts={facts} />
          <p className="mt-2 rounded-2xl border border-border bg-surface p-3 text-[11px] leading-relaxed text-muted-foreground">
            ⚠️ Ces indicateurs sont fournis à titre informatif et ne remplacent pas l'avis d'un
            professionnel de santé.
          </p>
        </>
      )}

      {sheet === "profile" && <MetabolicProfileSheet current={profile} onClose={close} />}
      {sheet === "analysis" && (
        <MetabolicAnalysisSheet
          analysis={buildMetabolicAnalysis({
            dailyTDEE: energy.tdee,
            adaptiveTdee: energy.observedTdee,
            calibration: energy.calibration,
            calorieGoalKcal: facts.calories.goal,
          })}
          onClose={close}
        />
      )}
      {sheet === "goal" && (
        <PhysicalGoalSheet
          onClose={close}
          currentWeightKg={facts.trendWeightKg}
          selectedBodyComposition={facts.body.composition}
          defaultGoal={facts.calories.strategyGoal}
        />
      )}
      {sheet === "activity" && (
        <DailyActivityEntrySheet
          current={{
            steps: activity.latest?.steps?.value ?? null,
            restingHr: activity.latest?.restingHr?.value ?? null,
            hrvMs: activity.latest?.hrvMs?.value ?? null,
          }}
          onClose={close}
        />
      )}
    </div>
  );
}

/** L'essentiel d'un coup d'œil ; absent tant qu'aucune donnée utile n'existe. */
function Summary({ facts: { physicalGoal, calories, energy } }: { facts: SanteFacts }) {
  const adaptiveKcal = energy.calibration.adaptiveTdeeKcal;
  if (!physicalGoal && calories.goal == null && adaptiveKcal == null) return null;
  return (
    <div className="mb-6 grid grid-cols-2 gap-2">
      {physicalGoal && (
        <SummaryCard label="Objectif" value={GOAL_LABELS[physicalGoal.goal]}>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {GOAL_PROGRESS_LABELS[physicalGoal.progress]}
          </p>
        </SummaryCard>
      )}
      {adaptiveKcal != null && (
        <SummaryCard label="TDEE adaptatif" value={`${adaptiveKcal} kcal`} />
      )}
      {calories.goal != null && (
        <SummaryCard label="Objectif actuel" value={`${calories.goal} kcal`} />
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/5 bg-card/60 p-3">
      <p className={LABEL}>{label}</p>
      <p className="text-xs font-bold">{value}</p>
      {children}
    </div>
  );
}

function BodySection({ facts: { body, loading } }: { facts: SanteFacts }) {
  const { weight, weightDelta, bmi, composition, measurementCount: count } = body;
  const plural = count > 1 ? "s" : "";
  return (
    <Section title="Corps">
      <div className="grid grid-cols-2 gap-2">
        <Fact
          icon={Scale}
          label="Poids actuel"
          loading={loading.body}
          value={weight}
          unit="kg"
          title={weightDelta != null ? `${signed(weightDelta)} kg vs mesure précédente` : undefined}
          missing={NO_ENTRY}
        />
        <Fact
          icon={Ruler}
          label="IMC"
          loading={loading.body}
          value={bmi}
          title={bmi != null ? BMI_LABELS[bmiCategory(bmi)] : undefined}
          missing={NO_ENTRY}
        />
      </div>
      {/* Jamais « masse musculaire » : Cortex ne mesure que la masse maigre (eau, os, organes, muscle). */}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Fact
          icon={Gauge}
          label="Masse grasse estimée"
          value={composition && (computeFatMass(weight, composition.bodyFatPercent) ?? "—")}
          unit="kg"
          caption="Body Fat Cortex"
          title={composition ? compositionSource(composition) : undefined}
          missing={{ reason: "Aucune estimation Cortex" }}
        />
        <Fact
          icon={Gauge}
          label="Masse maigre estimée"
          value={composition && Math.round(composition.leanMassKg * 10) / 10}
          unit="kg"
          title="Eau, os, organes et muscle — pas uniquement le muscle"
          missing={{ reason: "Aucune estimation Cortex" }}
        />
      </div>
      {composition?.methodsUsed.length === 1 && (
        <p className={`mt-2 px-1 ${NOTE}`}>
          {composition.methodsUsed[0] === "measurements"
            ? "Ajoute une estimation par photos pour affiner la fourchette Cortex."
            : "Ajoute une estimation par mensurations pour renforcer l'estimation Cortex."}
        </p>
      )}
      {composition?.disagreement && (
        <p className={`mt-2 px-1 ${NOTE}`}>
          Les deux estimations diffèrent sensiblement. La fourchette Cortex est élargie.
        </p>
      )}
      <Pointer
        className="mt-3"
        title="Historique du poids et composition corporelle"
        text={
          count > 0 ? `${count} mesure${plural} enregistrée${plural}` : "Aucune mesure enregistrée"
        }
      >
        <Link to="/corps" search={{ onglet: "mesures" }} className={PILL}>
          Voir tout
        </Link>
      </Pointer>
      <Link
        to="/corps"
        search={{ onglet: "mesures" }}
        className="mt-2 flex items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.02] px-4 py-3 transition-colors hover:border-primary/30"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-muted-foreground">
          <Scan className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium">Estimation Body Fat par photos</p>
          <p className="text-[11px] text-muted-foreground">
            Dans l'onglet Mesures. Une estimation, jamais une mesure exacte.
          </p>
        </div>
      </Link>
    </Section>
  );
}

function MetabolismSection({ facts, open }: { facts: SanteFacts; open: Open }) {
  const { loading, profile, calories } = facts;
  const { bmr, neat, eat, tef, tdee, observedTdee, calibration } = facts.energy;
  const completeProfile = {
    reason: "Profil à compléter",
    ctaLabel: "Compléter mon profil",
    onAction: () => open("profile"),
  };
  const early = observedTdee.status === "early_estimate";
  const loadingHistory = loading.body || loading.range;
  return (
    <Section title="Métabolisme">
      <div className="grid grid-cols-3 gap-2">
        <Fact
          icon={Flame}
          label="Métabolisme de base"
          value={bmr}
          unit="kcal/j"
          missing={completeProfile}
        />
        <Fact
          icon={Zap}
          label="TDEE"
          loading={loading.todayActivity || loading.profile || loading.nutrition}
          value={tdee.status === "complete" ? tdee.totalKcal : null}
          unit="kcal/j"
          caption="Estimation"
          title="Dépense quotidienne totale = BMR + NEAT + EAT + TEF"
          missing={profile.incomplete ? completeProfile : undefined}
        />
        <Fact
          icon={TrendingUp}
          label="Objectif calorique"
          value={calories.goal}
          unit="kcal/j"
          missing={NO_ENTRY}
        />
        <Fact
          icon={Gauge}
          label="TDEE observé"
          loading={loadingHistory}
          value={
            observedTdee.status === "insufficient_data"
              ? null
              : `${early ? "~" : ""}${observedTdee.observedTdeeKcal}`
          }
          unit="kcal/j"
          caption={early ? "Estimation précoce" : "Basé sur tes données"}
          title={`Dépense estimée à partir de tes calories réellement consommées et de l'évolution de ton poids — ${observedTdee.reason}`}
        />
        <Fact
          icon={Gauge}
          label="TDEE adaptatif"
          loading={loadingHistory}
          value={calibration.adaptiveTdeeKcal}
          unit="kcal/j"
          caption={CALIBRATION_CAPTIONS[calibration.state]}
          title={`Meilleure estimation personnalisée de Cortex (modèle + observation, sans jamais remplacer l'un par l'autre) — ${calibration.reason}`}
        />
        <Fact
          icon={Footprints}
          label="NEAT"
          loading={loading.todayActivity || loading.profile}
          value={neat.kcal}
          unit="kcal/j"
          caption="Estimation"
          title="Non-Exercise Activity Thermogenesis — activité quotidienne non sportive (marche, déplacements, tâches)"
          missing={profile.incomplete || profile.activityLevelMissing ? completeProfile : undefined}
        />
        <Fact
          icon={Timer}
          label="EAT"
          value={eat.kcal}
          unit="kcal/j"
          caption="Estimation"
          title="Exercise Activity Thermogenesis — énergie dépensée pendant tes séances enregistrées aujourd'hui"
        />
        <Fact
          icon={Flame}
          label="TEF"
          loading={loading.nutrition}
          value={tef.totalKcal}
          unit="kcal/j"
          caption="Estimation"
          title="Thermic Effect of Food — énergie dépensée pour digérer les aliments réellement consommés aujourd'hui"
        />
      </div>
      <Pointer
        className="mt-2"
        title="Comprendre ton TDEE adaptatif"
        text="Modélisé, observé, adaptatif — le détail du calcul."
      >
        <button type="button" onClick={() => open("analysis")} className={PILL}>
          Voir l'analyse
        </button>
      </Pointer>
      {calories.goal == null && (
        <p className={`mt-2 px-1 ${NOTE}`}>
          Définis tes objectifs caloriques dans{" "}
          <Link
            to="/nutrition"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            Nutrition
          </Link>{" "}
          pour voir ton objectif calorique quotidien.
        </p>
      )}
    </Section>
  );
}

function CalorieSection({ facts: { calories } }: { facts: SanteFacts }) {
  const { goal: current, mode, strategyGoal, strategyRate, strategy } = calories;
  const updatePreference = useUpdateCalorieStrategyPreference();
  const { data: last } = useLastAdjustment("calorie_goal_adjustments");
  const { recommendedCalories, dailyDeltaKcal, estimatedWeeklyWeightChangeKg: weekly } = strategy;
  const gap = current != null && recommendedCalories != null ? recommendedCalories - current : null;

  const chooseGoal = (goal: CalorieStrategyGoal) => {
    const rate = goal === strategyGoal ? strategyRate : "moderate";
    updatePreference.mutate({ mode, goal, targetRate: goal === "maintenance" ? null : rate });
  };

  return (
    <Section title="Stratégie calorique">
      <Segmented
        options={{ ...GOAL_LABELS, fat_loss: "Perte de graisse" }}
        value={strategyGoal}
        onChange={chooseGoal}
      />
      <RatePicker
        className="mt-2"
        goal={strategyGoal}
        value={strategyRate}
        onChange={(targetRate) => updatePreference.mutate({ mode, targetRate })}
      />
      <ModePicker
        className="mt-3"
        label="Mode de gestion"
        mode={mode}
        automaticText="Cortex peut appliquer progressivement les ajustements, dans les limites prévues."
        confirmTitle="Activer le mode automatique ?"
        confirmPoints={[
          "Cortex pourra modifier ton objectif calorique.",
          "Les ajustements sont plafonnés (jamais un grand saut d'un coup).",
          "Ils sont espacés dans le temps, jamais quotidiens.",
          "Tu peux revenir en manuel à tout moment.",
          "Les macros ne sont jamais modifiées automatiquement.",
        ]}
        onChange={(next) => updatePreference.mutate({ mode: next })}
      />

      {recommendedCalories == null ? (
        <Unavailable className="mt-2" reason={strategy.limitReasons[0]} />
      ) : (
        <div className={`mt-2 ${CARD}`}>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className={LABEL}>TDEE de référence</p>
              <p className="text-sm font-bold">{strategy.referenceTdeeKcal} kcal</p>
              <p className="text-[10px] text-muted-foreground/60">
                {strategy.referenceSource === "adaptive" ? "Adaptatif" : "Modélisé"}
              </p>
            </div>
            <div>
              <p className={LABEL}>Apport recommandé</p>
              <p className="text-sm font-bold text-primary">{recommendedCalories} kcal</p>
              {!!dailyDeltaKcal && (
                <p className="text-[10px] text-muted-foreground/60">
                  {signed(dailyDeltaKcal)} kcal/j
                </p>
              )}
            </div>
          </div>
          {!!weekly && (
            <p className="mt-2.5 text-[11px] text-muted-foreground">
              Rythme estimé : {signed(weekly)} kg/semaine
            </p>
          )}

          <div className="my-3 border-t border-border" />
          <Row label="Objectif actuel">{current != null ? `${current} kcal` : "Non défini"}</Row>
          <Row label="Recommandation Cortex">{recommendedCalories} kcal</Row>
          {!!gap && <Row label="Écart">{signed(gap)} kcal</Row>}

          {mode === "automatic" ? (
            <AutomaticNotice
              title="Mode automatique actif"
              text="Cortex ajuste progressivement ton objectif calorique lorsque tes données justifient un changement."
            >
              {calories.cooldown && (
                <p className="mt-1.5 text-[11px] text-muted-foreground/70">
                  Prochain ajustement possible après la période de stabilisation.
                </p>
              )}
            </AutomaticNotice>
          ) : (
            <ApplyOrDone
              done={gap === 0 && "Ton objectif est déjà aligné avec la recommandation."}
              pending={calories.applying}
              onApply={calories.apply}
            />
          )}
          <LimitReasons reasons={strategy.limitReasons} />
        </div>
      )}

      {last && (
        <LastAdjustment
          title="Dernier ajustement"
          adjustment={last}
          changes={[`${change(last.previous_calories, last.applied_calories)} kcal`]}
        />
      )}
    </Section>
  );
}

const MACROS = [
  { label: "Protéines", key: "proteins", grams: "proteinsG", lock: "proteinLocked" },
  { label: "Glucides", key: "carbs", grams: "carbsG", lock: "carbsLocked" },
  { label: "Lipides", key: "fats", grams: "fatsG", lock: "fatLocked" },
] as const;

function MacroSection({ facts: { macros, body } }: { facts: SanteFacts }) {
  const { current, mode, locks, strategy } = macros;
  const { composition } = body;
  const updatePreference = useUpdateMacroStrategyPreference();
  const { data: last } = useLastAdjustment("macro_goal_adjustments");
  const onLeanMass = strategy.proteinBasis === "lean_mass";

  return (
    <Section title="Répartition recommandée">
      <ModePicker
        className="mb-3"
        label="Gestion des macros"
        mode={mode}
        automaticText="Cortex peut ajuster tes macros progressivement, sans jamais toucher aux macros verrouillées."
        confirmTitle="Activer les macros automatiques ?"
        confirmPoints={[
          "Cortex pourra ajuster tes macros pour rester cohérent avec ton objectif calorique.",
          "Les macros verrouillées ne sont jamais modifiées.",
          "Aucun délai artificiel : un changement de calories réaligne tes macros le jour même.",
          "Tu peux revenir en manuel à tout moment.",
        ]}
        onChange={(next) => updatePreference.mutate({ mode: next })}
      />

      {strategy.proteinsG == null ? (
        <Unavailable reason={strategy.limitReasons[0]} />
      ) : (
        <div className={CARD}>
          <div className="flex items-center justify-between gap-2">
            <span className={LABEL}>Objectif actif</span>
            <span className="text-xs font-semibold">{strategy.calorieTarget} kcal</span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {MACROS.map(({ label, key, grams, lock }) => {
              const locked = locks[lock];
              const LockIcon = locked ? Lock : Unlock;
              return (
                <div key={key} className="relative">
                  <button
                    type="button"
                    onClick={() => updatePreference.mutate({ [lock]: !locked })}
                    aria-label={`${locked ? "Déverrouiller" : "Verrouiller"} ${label.toLowerCase()}`}
                    className={
                      "absolute -top-1 right-0 rounded-full p-1 transition-colors " +
                      (locked
                        ? "text-primary"
                        : "text-muted-foreground/40 hover:text-muted-foreground")
                    }
                  >
                    <LockIcon className="h-3 w-3" />
                  </button>
                  <p className={"text-lg font-bold " + (key === "proteins" ? "text-primary" : "")}>
                    {strategy[grams]} g
                  </p>
                  <p className="text-[10px] text-muted-foreground">{label}</p>
                </div>
              );
            })}
          </div>

          <div className="my-3 border-t border-border" />
          {MACROS.map(({ label, key, grams }) => (
            <Row key={key} label={label}>
              {current[key] != null ? `${current[key]} g` : "Non défini"} → {strategy[grams]} g
            </Row>
          ))}

          {onLeanMass && composition && (
            <div className="mt-3 rounded-xl bg-white/[0.03] p-3">
              <p className={LABEL}>Base de calcul des protéines</p>
              <p className="mt-0.5 text-xs font-semibold text-foreground">Masse maigre</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Masse maigre estimée utilisée : {formatWeightKg(composition.leanMassKg)} kg
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Body Fat Cortex : {compositionSource(composition)}
                {composition.isRange ? " · fourchette estimée" : ""}
              </p>
            </div>
          )}

          {mode === "automatic" && composition && !composition.usableForAutomaticAdjustment && (
            <p className={`mt-2 ${NOTE}`}>{notReliableEnough(composition)}</p>
          )}

          <p className={`mt-3 ${NOTE}`}>
            {onLeanMass
              ? "Cortex peut utiliser ta composition corporelle lorsqu'elle est suffisamment récente et fiable. Sinon, la recommandation reste basée sur ton poids."
              : "Protéines basées sur ton poids et ton objectif · Lipides = minimum nutritionnel prévu par la stratégie · Glucides = calories restantes."}
          </p>

          {mode === "automatic" ? (
            <AutomaticNotice
              title="Macros automatiques actives"
              text="Cortex maintient tes macros cohérentes avec ton objectif calorique. Les macros verrouillées ne sont jamais modifiées."
            />
          ) : (
            <ApplyOrDone
              done={
                strategy.allMacrosLocked
                  ? "Toutes les macros sont verrouillées — Cortex ne peut rien recalculer."
                  : macros.aligned && "Tes macros sont déjà alignées."
              }
              pending={macros.applying}
              onApply={macros.apply}
            />
          )}
          <LimitReasons
            reasons={
              strategy.locksIncompatible
                ? [
                    "Impossible d'aligner complètement les macros. Les valeurs verrouillées représentent déjà plus de calories que ton objectif actuel.",
                  ]
                : strategy.limitReasons
            }
          />
        </div>
      )}

      {last && (
        <LastAdjustment
          title="Dernier ajustement macros"
          adjustment={last}
          changes={[
            `P ${change(last.previous_proteins, last.applied_proteins)} g`,
            `G ${change(last.previous_carbs, last.applied_carbs)} g`,
            `L ${change(last.previous_fats, last.applied_fats)} g`,
          ]}
        />
      )}
    </Section>
  );
}

function PhysicalGoalSection({ facts, open }: { facts: SanteFacts; open: Open }) {
  const cancel = useCancelPhysicalGoal();
  const complete = useCompletePhysicalGoal();
  const updateRate = useUpdatePhysicalGoalRate();
  const goal = facts.physicalGoal;
  if (!goal) {
    return (
      <Section title="Objectif physique">
        <button
          type="button"
          onClick={() => open("goal")}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-3.5 text-left"
        >
          <div>
            <p className="text-xs font-medium">Aucun objectif physique actif</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Définis un objectif de poids/composition corporelle et suis ta progression.
            </p>
          </div>
          <TrendingUp className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </Section>
    );
  }

  const { trajectory, bodyFatProjection } = goal;
  const further = isFurtherThanStart({ ...goal, currentWeightKg: facts.trendWeightKg });
  const weeks = trajectory?.status === "ok" ? trajectory.estimatedDurationWeeks : null;
  const zone = trajectory?.maintenanceZoneKg;
  return (
    <Section title="Objectif physique">
      <div className={CARD}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold">{GOAL_LABELS[goal.goal]}</span>
          {goal.targetRate && (
            <span className="text-[11px] text-muted-foreground">
              {rateDefinition(goal.goal, goal.targetRate)?.label ?? goal.targetRate}
            </span>
          )}
        </div>
        <p className="mt-1 text-sm font-semibold">
          {goal.startingWeightKg != null ? `${formatWeightKg(goal.startingWeightKg)} kg` : "—"}
          {goal.targetWeightKg != null && ` → ${formatWeightKg(goal.targetWeightKg)} kg`}
        </p>
        <div className="mt-2 flex items-center gap-1.5 text-[11px]">
          <span className="text-muted-foreground">Progression</span>
          <span className="font-semibold text-foreground">
            {GOAL_PROGRESS_LABELS[goal.progress]}
          </span>
        </div>
        {weeks != null && (
          <p className="mt-1 text-[11px] text-muted-foreground">
            {further
              ? "Tu es plus loin de ta cible qu'au départ : impossible d'annoncer une durée."
              : `≈ ${weeks} semaine${weeks > 1 ? "s" : ""}, si tu tiens ce rythme`}
          </p>
        )}
        {zone && (
          <p className="mt-1 text-[11px] text-muted-foreground">
            Zone de maintien ≈ {formatWeightKg(zone.minKg)}–{formatWeightKg(zone.maxKg)} kg
          </p>
        )}
        {bodyFatProjection.projectedWeightAtTargetBFKg != null && (
          <p className={`mt-1 ${NOTE}`}>
            Poids théorique à {goal.targetBodyFatPercent} % BF ≈{" "}
            {formatWeightKg(bodyFatProjection.projectedWeightAtTargetBFKg)} kg (projection
            théorique, masse maigre supposée constante)
          </p>
        )}

        <RatePicker
          className="mt-3"
          goal={goal.goal}
          value={goal.targetRate}
          onChange={(targetRate) => updateRate.mutate({ id: goal.id, targetRate })}
          disabled={updateRate.isPending}
        />
        {goal.likelyReached && (
          <PrimaryButton onClick={() => complete.mutate(goal.id)} disabled={complete.isPending}>
            Marquer comme atteint
          </PrimaryButton>
        )}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => open("goal")}
            className="flex-1 rounded-xl border border-border bg-card py-2 text-[11px] font-semibold text-foreground"
          >
            Nouvel objectif
          </button>
          <button
            type="button"
            onClick={() => cancel.mutate(goal.id)}
            disabled={cancel.isPending}
            className="flex-1 rounded-xl border border-border bg-card py-2 text-[11px] font-semibold text-muted-foreground disabled:opacity-60"
          >
            Annuler
          </button>
        </div>
      </div>
    </Section>
  );
}

const INTAKES = [
  {
    key: "calories",
    label: "Calories",
    unit: "kcal",
    icon: Flame,
    color: "text-primary",
    bar: "from-primary to-primary-glow",
  },
  {
    key: "proteins",
    label: "Protéines",
    unit: "g",
    icon: Beef,
    color: "text-red-400",
    bar: "from-red-500 to-orange-400",
  },
  {
    key: "carbs",
    label: "Glucides",
    unit: "g",
    icon: Wheat,
    color: "text-amber-400",
    bar: "from-amber-500 to-yellow-400",
  },
  {
    key: "fats",
    label: "Lipides",
    unit: "g",
    icon: Flame,
    color: "text-fuchsia-400",
    bar: "from-fuchsia-500 to-pink-400",
  },
] as const;

function NutritionSection({ facts: { nutrition, loading } }: { facts: SanteFacts }) {
  const { totals, remaining, goals } = nutrition;
  return (
    <Section title="Nutrition">
      <div className={`space-y-3 ${CARD}`}>
        {loading.nutrition ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <>
            {INTAKES.map(({ key, label, unit, icon: Icon, color, bar }) => {
              const goal = goals?.[key] ?? null;
              const pct =
                goal != null && goal > 0
                  ? Math.min(100, Math.max(0, Math.round((totals[key] / goal) * 100)))
                  : 0;
              return (
                <div key={key}>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-medium">
                      <Icon className={`h-3.5 w-3.5 ${color}`} />
                      {label}
                    </span>
                    <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">
                      {Math.round(totals[key])}
                      {goal != null ? ` / ${goal}` : ""} {unit}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
                    <motion.div
                      className={`h-full rounded-full bg-gradient-to-r ${bar}`}
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.9, ease: "easeOut" }}
                    />
                  </div>
                </div>
              );
            })}
            {remaining && (
              <p className="pt-1 text-[11px] text-muted-foreground">
                {remaining.calories == null
                  ? "Définis un objectif calorique pour suivre ta progression"
                  : remaining.calories >= 0
                    ? `${remaining.calories} kcal restantes aujourd'hui`
                    : `${-remaining.calories} kcal au-delà de l'objectif`}
              </p>
            )}
          </>
        )}
      </div>
    </Section>
  );
}

function ActivitySections({ facts, open }: { facts: SanteFacts; open: Open }) {
  const { latest, week, recovery } = facts.activity;
  const recorded = (field: "steps" | "restingHr" | "hrvMs", ctaLabel: string) => {
    const entry = latest?.[field];
    return {
      value: entry?.value,
      caption: entry?.source === "manual" ? "Saisie manuelle" : "Importé",
      title: latest?.date,
      missing: { ctaLabel, onAction: () => open("activity") },
    };
  };
  const hrv = recorded("hrvMs", "Ajouter ma HRV");
  return (
    <>
      <Section title="Activité">
        <div className="grid grid-cols-2 gap-2">
          <Fact
            icon={HeartPulse}
            label="Séances (7j)"
            loading={facts.loading.workouts}
            value={week.sessionCount}
          />
          <Fact
            icon={Flame}
            label="Calories brûlées (7j)"
            loading={facts.loading.workouts}
            value={week.caloriesBurned}
            unit="kcal"
          />
          <Fact
            icon={Footprints}
            label={latest?.steps ? "Pas (dernier relevé)" : "Pas quotidiens"}
            {...recorded("steps", "Ajouter mes pas")}
          />
        </div>
        <p className={`mt-2 px-1 ${NOTE}`}>
          Cortex fonctionne sans montre connectée — saisis tes pas manuellement, ou connecte plus
          tard une source d'import (Apple Health...) qui alimentera la même donnée.
        </p>
      </Section>

      <Section title="Santé">
        <div className="grid grid-cols-2 gap-2">
          <Fact
            icon={HeartPulse}
            label="FC au repos"
            unit="bpm"
            {...recorded("restingHr", "Ajouter ma FC au repos")}
          />
          <Fact
            icon={Sparkles}
            label="Variabilité (HRV)"
            unit="ms"
            {...hrv}
            title={`${hrv.title} — comparer uniquement des mesures de même provenance`}
          />
          {/* Un seul signal défendable : la FC de repos face à la moyenne personnelle. */}
          <Fact
            icon={Battery}
            label="Récupération"
            value={
              recovery.status === "insufficient_data" ? null : RECOVERY_LABELS[recovery.status]
            }
            caption="FC repos vs ta moyenne"
            title={recovery.reason}
            missing={{ reason: recovery.reason }}
          />
        </div>
      </Section>
    </>
  );
}

/** Analyse IA, uniquement à la demande : tout le reste de la page fonctionne sans elle. */
function InsightSection({ facts }: { facts: SanteFacts }) {
  const { data, isError, error, isPending, mutate } = useNutritionHealthInsight();
  const analyze = () => mutate(facts.analysisContext());

  if (data) {
    return (
      <Section title="Analyse IA">
        <div className="space-y-3">
          <div className={CARD}>
            <div className="flex items-center gap-2">
              <span
                className={
                  "h-2 w-2 shrink-0 rounded-full " +
                  {
                    good: "bg-emerald-400",
                    attention: "bg-amber-400",
                    insufficient_data: "bg-muted-foreground",
                  }[data.status]
                }
              />
              <p className="text-sm font-bold">{data.headline}</p>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">{data.summary}</p>

            {data.insights.length > 0 && (
              <div className="mt-3 space-y-2 border-t border-border pt-3">
                {data.insights.map((insight, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span
                      className={
                        "mt-1 h-1.5 w-1.5 shrink-0 rounded-full " +
                        (insight.severity === "attention"
                          ? "bg-amber-400"
                          : "bg-muted-foreground/50")
                      }
                    />
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold">{insight.title}</p>
                      <p className={NOTE}>{insight.explanation}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {data.nextSteps.length > 0 && (
              <div className="mt-3 border-t border-border pt-3">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Pistes
                </p>
                <ul className="space-y-1">
                  {data.nextSteps.map((step, i) => (
                    <li key={i} className={NOTE}>
                      • {step}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={analyze}
            disabled={isPending}
            className="w-full rounded-xl border border-border bg-card py-2.5 text-[12px] font-semibold text-foreground disabled:opacity-60"
          >
            {isPending ? "Analyse en cours…" : "Réanalyser"}
          </button>
        </div>
      </Section>
    );
  }

  return (
    <Section title="Analyse IA">
      {isError ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-4 text-center">
          <p className="text-xs font-medium text-muted-foreground">
            {error instanceof Error ? error.message : "Analyse indisponible pour le moment."}
          </p>
          <button
            type="button"
            onClick={analyze}
            className="mt-3 text-[11px] font-semibold text-primary"
          >
            Réessayer
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={analyze}
          disabled={isPending}
          className={`flex w-full items-center gap-3 text-left disabled:opacity-60 ${CARD}`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-primary text-primary-foreground">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold">
              {isPending ? "Analyse en cours…" : "Analyser ma situation"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Cortex explique tes données actuelles — il ne calcule ni ne change rien.
            </p>
          </div>
        </button>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------------
// Briques communes aux sections
// ---------------------------------------------------------------------

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Une mesure : squelette pendant la lecture, valeur, ou raison de son absence (jamais un faux 0). */
function Fact({
  icon: Icon,
  label,
  value,
  loading,
  missing,
  ...stat
}: {
  icon: LucideIcon;
  label: string;
  value: string | number | null | undefined;
  loading?: boolean;
  missing?: { reason?: string; ctaLabel?: string; onAction?: () => void };
  unit?: string;
  caption?: string;
  title?: string;
}) {
  if (loading) return <Skeleton className="h-[84px] rounded-2xl" />;
  const icon = <Icon className="h-4 w-4" />;
  return value == null ? (
    <InsufficientDataTile icon={icon} label={label} {...missing} />
  ) : (
    <StatTile
      icon={icon}
      label={label}
      value={typeof value === "number" ? french(value) : value}
      {...stat}
    />
  );
}

/** Renvoi vers un détail : titre, précision, et le bouton ou lien qui l'ouvre. */
function Pointer({
  title,
  text,
  className,
  children,
}: {
  title: string;
  text: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`${className} flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-card`}
    >
      <div className="min-w-0">
        <p className="text-xs font-medium">{title}</p>
        <p className="text-[11px] text-muted-foreground">{text}</p>
      </div>
      {children}
    </div>
  );
}

/** Gestion manuelle ou automatique ; passer en automatique demande une confirmation. */
function ModePicker({
  label,
  mode,
  automaticText,
  confirmTitle,
  confirmPoints,
  onChange,
  className,
}: {
  label: string;
  mode: CalorieStrategyMode;
  automaticText: string;
  confirmTitle: string;
  confirmPoints: string[];
  onChange: (mode: CalorieStrategyMode) => void;
  className: string;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <div className={className}>
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <Segmented
          options={{ manual: "Manuel", automatic: "Automatique" }}
          value={mode}
          onChange={(next) =>
            next === "automatic" && mode === "manual" ? setConfirming(true) : onChange(next)
          }
        />
        <p className={`mt-1.5 ${NOTE}`}>
          {mode === "manual" ? "Cortex recommande, tu décides quand appliquer." : automaticText}
        </p>
      </div>
      {confirming && (
        <div className={`${className} rounded-2xl border border-primary/30 bg-primary/5 p-4`}>
          <p className="text-xs font-semibold text-foreground">{confirmTitle}</p>
          <ul className={`mt-2 space-y-1 ${NOTE}`}>
            {confirmPoints.map((point) => (
              <li key={point}>• {point}</li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => {
                onChange("automatic");
                setConfirming(false);
              }}
              className="flex-1 rounded-lg bg-gradient-primary py-1.5 text-[11px] font-semibold text-primary-foreground shadow-glow"
            >
              Activer
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="flex-1 rounded-lg border border-border bg-card py-1.5 text-[11px] font-semibold text-foreground"
            >
              Annuler
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Unavailable({ reason, className = "" }: { reason?: string; className?: string }) {
  return (
    <div
      className={`${className} rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-4 text-center`}
    >
      <p className="text-xs font-medium text-muted-foreground/70">Recommandation indisponible</p>
      {reason && <p className="mt-1 text-[11px] text-muted-foreground/50">{reason}</p>}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-1 flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{children}</span>
    </div>
  );
}

function PrimaryButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="mt-3 w-full rounded-xl bg-gradient-primary py-2 text-[11px] font-semibold text-primary-foreground shadow-glow disabled:opacity-60"
    >
      {children}
    </button>
  );
}

/** Bouton « Appliquer » d'une recommandation, ou la phrase disant qu'il n'y a rien à appliquer. */
function ApplyOrDone({
  done,
  pending,
  onApply,
}: {
  done: string | false;
  pending: boolean;
  onApply: () => void;
}) {
  if (done) return <p className="mt-3 text-center text-[11px] text-muted-foreground">{done}</p>;
  return (
    <PrimaryButton onClick={onApply} disabled={pending}>
      {pending ? "Application…" : "Appliquer"}
    </PrimaryButton>
  );
}

function AutomaticNotice({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="mt-3 rounded-xl bg-white/[0.03] p-3">
      <p className="text-[11px] font-semibold text-foreground">{title}</p>
      <p className={`mt-1 ${NOTE}`}>{text}</p>
      {children}
    </div>
  );
}

function LimitReasons({ reasons }: { reasons: string[] }) {
  if (reasons.length === 0) return null;
  return <p className={`mt-2.5 ${NOTE}`}>{reasons.join(" ")}</p>;
}

const change = (previous: number | null, applied: number) =>
  previous != null ? `${previous} → ${applied}` : String(applied);

function LastAdjustment({
  title,
  adjustment,
  changes,
}: {
  title: string;
  adjustment: { mode: string; created_at: string };
  changes: string[];
}) {
  return (
    <div className="mt-2 rounded-2xl border border-border bg-card/50 p-3">
      <p className={LABEL}>{title}</p>
      <div className="mt-1 space-y-0.5 text-xs font-semibold">
        {changes.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      <p className="mt-1 text-[10px] text-muted-foreground/60">
        {adjustment.mode === "automatic" ? "Automatique" : "Manuel"} ·{" "}
        {new Date(adjustment.created_at).toLocaleDateString("fr-FR", {
          day: "numeric",
          month: "long",
        })}
      </p>
    </div>
  );
}

const compositionSource = ({ methodsUsed, confidence }: SelectedBodyComposition) =>
  `${describeCortexBodyFatSources(methodsUsed)} · ${CONFIDENCE_LABELS[confidence]}`;

/** Pourquoi la composition corporelle ne pilote pas les protéines automatiques. */
function notReliableEnough({ disagreement, methodsUsed }: SelectedBodyComposition): string {
  if (disagreement) {
    return "Les estimations mensurations et photos diffèrent sensiblement — pas encore assez fiable pour ajuster tes protéines automatiquement.";
  }
  if (!methodsUsed.includes("measurements")) {
    return "Estimation photo disponible — utilisée à titre indicatif, pas encore assez fiable pour ajuster tes protéines automatiquement.";
  }
  return "Estimation Cortex disponible mais pas assez fiable pour ajuster tes protéines automatiquement — reste utilisée à titre indicatif.";
}
