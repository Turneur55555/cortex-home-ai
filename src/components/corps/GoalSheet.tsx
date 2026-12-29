import { useState, type ReactNode } from "react";
import { Calculator, Sparkles, UserRound } from "lucide-react";
import { AutoSwitch } from "@/components/corps/AutoSwitch";
import { CapChart } from "@/components/corps/CapChart";
import { longDate } from "@/components/corps/chartAxis";
import { InsightSheet } from "@/components/corps/InsightSheet";
import { MacrosPanel } from "@/components/corps/MacrosPanel";
import { NeedsSheet } from "@/components/corps/NeedsSheet";
import { GOAL_LABELS, RatePicker, Segmented } from "@/components/fitness/GoalPickers";
import { MetabolicProfileSheet } from "@/components/fitness/MetabolicProfileSheet";
import { PhysicalGoalSheet } from "@/components/fitness/PhysicalGoalSheet";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Row, Rows } from "@/components/shared/Rows";
import type { Corps } from "@/hooks/useCorps";
import { useGoalCap } from "@/hooks/useGoalCap";
import { useLastAdjustment, useUpdateCalorieStrategyPreference } from "@/hooks/useNutritionGoals";
import {
  useCancelPhysicalGoal,
  useCompletePhysicalGoal,
  useUpdatePhysicalGoalRate,
} from "@/hooks/usePhysicalGoal";
import type { SanteFacts } from "@/hooks/useSanteFacts";
import { localDateYMD } from "@/lib/dates";
import {
  rateDefinition,
  type CalorieStrategyGoal,
  type TargetRate,
} from "@/lib/fitness/calorieStrategy";
import { isFurtherThanStart } from "@/lib/fitness/goalProgress";
import { NEAT_ACTIVITY_LEVEL_OPTIONS } from "@/lib/fitness/neat";
import { formatSignedKg, formatWeightKg } from "@/lib/fitness/weightLog";
import { cn } from "@/lib/utils";

type Goal = NonNullable<SanteFacts["physicalGoal"]>;
type Panel = "newGoal" | "profile" | "analysis" | "insight" | "cancel";

/** En dessous, un conseil ne change rien à l'assiette. */
const NOTABLE_KCAL = 50;

const kcal = (value: number) => value.toLocaleString("fr-FR");

/** « Objectif et calories » : ce que tu vises, à quel rythme, et ce que tu manges pour y arriver. */
export function GoalSheet({
  open,
  corps: { facts, fatMeasure },
  onClose,
}: {
  open: boolean;
  corps: Corps;
  onClose: () => void;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  const cancel = useCancelPhysicalGoal();
  const { physicalGoal: goal, profile, calories } = facts;
  const activity = NEAT_ACTIVITY_LEVEL_OPTIONS.find(({ value }) => value === profile.activityLevel);

  return (
    <>
      <DragSheet open={open} title="Objectif et calories" onClose={onClose}>
        <div className="flex flex-col gap-7 pb-5">
          <GoalPart
            facts={facts}
            onNew={() => setPanel("newGoal")}
            onCancel={() => setPanel("cancel")}
          />
          <CaloriesPart facts={facts} />
          <MacrosPanel facts={facts} />
          <Rows>
            <Row
              icon={UserRound}
              title="Mon profil"
              detail={
                profile.incomplete
                  ? "À compléter pour estimer ta dépense"
                  : [
                      profile.age && `${profile.age} ans`,
                      profile.sex,
                      activity?.label.toLowerCase(),
                    ]
                      .filter(Boolean)
                      .join(", ")
              }
              onClick={() => setPanel("profile")}
            />
            <Row
              icon={Calculator}
              title="Comment c'est calculé"
              detail="Repos, mouvement, sport, digestion"
              onClick={() => setPanel("analysis")}
            />
            <Row
              icon={Sparkles}
              title="Un avis sur ma situation"
              detail="L'IA explique tes chiffres, sans rien changer"
              onClick={() => setPanel("insight")}
            />
          </Rows>
          <p className="text-[12px] leading-relaxed text-[#8f8f9e]">
            Ces chiffres sont des estimations. Ils ne remplacent pas l'avis d'un professionnel de
            santé.
          </p>
        </div>
      </DragSheet>

      {panel === "newGoal" && (
        <PhysicalGoalSheet
          onClose={close}
          currentWeightKg={facts.trendWeightKg}
          selectedBodyComposition={facts.body.composition}
          fatMeasure={fatMeasure}
          defaultGoal={calories.strategyGoal}
        />
      )}
      {panel === "profile" && <MetabolicProfileSheet current={profile} onClose={close} />}
      {panel === "analysis" && <NeedsSheet energy={facts.energy} onClose={close} />}
      {panel === "insight" && <InsightSheet facts={facts} onClose={close} />}
      {panel === "cancel" && goal && (
        <ConfirmDialog
          title="Abandonner cet objectif ?"
          message="Tes pesées et tes calories ne changent pas."
          confirmLabel="Abandonner"
          cancelLabel="Retour"
          onCancel={close}
          onConfirm={() => {
            cancel.mutate(goal.id);
            close();
          }}
        />
      )}
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="mb-2.5 text-[17px] font-extrabold tracking-tight">{title}</h3>
      {children}
    </section>
  );
}

function GoalPart({
  facts,
  onNew,
  onCancel,
}: {
  facts: SanteFacts;
  onNew: () => void;
  onCancel: () => void;
}) {
  const { physicalGoal: goal } = facts;
  if (!goal) {
    return (
      <Part title="Ton objectif">
        <p className={SOFT_TEXT}>Un poids à viser, et l'app te dit si tu y vas.</p>
        <button type="button" onClick={onNew} className={`${MAIN_BUTTON} mt-3 w-full`}>
          Choisir un objectif
        </button>
      </Part>
    );
  }
  return (
    <Part title="Ton objectif">
      <ActiveGoal goal={goal} facts={facts} />
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onNew} className={`${SOFT_BUTTON} flex-1`}>
          Changer d'objectif
        </button>
        <button
          type="button"
          onClick={onCancel}
          className={cn(SOFT_BUTTON, "flex-1 text-[#c3c3cf]")}
        >
          Abandonner
        </button>
      </div>
    </Part>
  );
}

function ActiveGoal({ goal, facts }: { goal: Goal; facts: SanteFacts }) {
  const complete = useCompletePhysicalGoal();
  const updateRate = useUpdatePhysicalGoalRate();
  const updateCalories = useUpdateCalorieStrategyPreference();
  const { cap, today, failed } = useGoalCap(facts);
  const { trajectory, targetWeightKg, targetBodyFatPercent } = goal;
  const zone = trajectory?.maintenanceZoneKg;
  const weeks = trajectory?.status === "ok" ? trajectory.estimatedDurationWeeks : null;
  const further = isFurtherThanStart({ ...goal, currentWeightKg: facts.trendWeightKg });

  const target =
    targetWeightKg != null
      ? `${formatWeightKg(targetWeightKg)} kg`
      : targetBodyFatPercent != null
        ? `${formatWeightKg(targetBodyFatPercent)} % de gras`
        : zone
          ? `${formatWeightKg(zone.minKg)} à ${formatWeightKg(zone.maxKg)} kg`
          : GOAL_LABELS[goal.goal];
  // Le rythme de l'objectif et celui des calories ne font qu'un : l'un décide de l'autre.
  const chooseRate = (targetRate: TargetRate) => {
    updateRate.mutate({ id: goal.id, targetRate });
    updateCalories.mutate({ mode: facts.calories.mode, goal: goal.goal, targetRate });
  };

  return (
    <>
      <p className="font-card text-[46px] font-extrabold leading-[0.95] text-primary-glow">
        {target}
      </p>
      <p className={`mt-2.5 ${SOFT_TEXT}`}>
        {GOAL_LABELS[goal.goal]}, depuis le {longDate(goal.startedAt)}
        {goal.startingWeightKg != null && ` à ${formatWeightKg(goal.startingWeightKg)} kg`}
        {targetWeightKg != null &&
          targetBodyFatPercent != null &&
          `, avec ${formatWeightKg(targetBodyFatPercent)} % de gras`}
      </p>

      {cap && !failed && cap.planned && cap.real && cap.status !== "early" && (
        <>
          <CapChart cap={cap} today={today} />
          <p className={`mt-1.5 ${SOFT_TEXT}`}>
            <b className="text-foreground">{formatSignedKg(cap.real.changeKg)} kg</b> sur ta
            balance, {formatSignedKg(cap.planned.changeKg)} kg prévus avec tes calories.
          </p>
        </>
      )}

      <RatePicker
        className="mt-3.5"
        goal={goal.goal}
        value={goal.targetRate}
        onChange={chooseRate}
        disabled={updateRate.isPending}
      />
      {weeks !== null && (
        <p className={`mt-2 ${SOFT_TEXT}`}>
          {further
            ? "Tu es plus loin de ta cible qu'au départ : impossible d'annoncer une durée."
            : `Environ ${weeks} semaine${weeks > 1 ? "s" : ""} si tu tiens ce rythme.`}
        </p>
      )}
      {goal.likelyReached && (
        <button
          type="button"
          onClick={() => complete.mutate(goal.id)}
          disabled={complete.isPending}
          className={`${MAIN_BUTTON} mt-3 w-full`}
        >
          Objectif atteint
        </button>
      )}
    </>
  );
}

function CaloriesPart({ facts }: { facts: SanteFacts }) {
  const { goal: current, mode, strategyGoal, strategyRate, strategy, cooldown } = facts.calories;
  const { physicalGoal } = facts;
  const update = useUpdateCalorieStrategyPreference();
  const { data: last } = useLastAdjustment("calorie_goal_adjustments");
  const { recommendedCalories: advised, limitReasons } = strategy;
  const chooseGoal = (goal: CalorieStrategyGoal) =>
    update.mutate({
      mode,
      goal,
      targetRate: goal === "maintenance" ? null : goal === strategyGoal ? strategyRate : "moderate",
    });
  const isClose =
    advised !== null && current !== null && Math.abs(advised - current) < NOTABLE_KCAL;
  // Un objectif posé à un rythme, des calories calculées à un autre : on le dit, et on aligne.
  const isApart =
    physicalGoal !== null &&
    (physicalGoal.goal !== strategyGoal ||
      (physicalGoal.targetRate !== null && physicalGoal.targetRate !== strategyRate));

  return (
    <Part title="Tes calories">
      {!physicalGoal && (
        <div className="mb-3 flex flex-col gap-2">
          <Segmented options={GOAL_LABELS} value={strategyGoal} onChange={chooseGoal} />
          <RatePicker
            goal={strategyGoal}
            value={strategyRate}
            onChange={(targetRate) => update.mutate({ mode, targetRate })}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Figure value={current === null ? "?" : kcal(current)} label="visées par jour" />
        <Figure
          value={advised === null ? "?" : kcal(advised)}
          label="conseillées"
          muted={isClose}
        />
      </div>
      {isApart && (
        <div className="mt-3 rounded-2xl bg-white/[0.05] p-3.5">
          <p className={SOFT_TEXT}>
            Ce conseil suit un rythme{" "}
            {rateDefinition(strategyGoal, strategyRate)?.label.toLowerCase() ?? "de maintien"}, ton
            objectif un rythme{" "}
            {rateDefinition(physicalGoal.goal, physicalGoal.targetRate)?.label.toLowerCase() ??
              "de maintien"}
            .
          </p>
          <button
            type="button"
            disabled={update.isPending}
            onClick={() =>
              update.mutate({
                mode,
                goal: physicalGoal.goal,
                targetRate: physicalGoal.targetRate,
              })
            }
            className={`${SOFT_BUTTON} mt-2.5 w-full`}
          >
            Suivre mon objectif
          </button>
        </div>
      )}

      {advised === null ? (
        limitReasons[0] && <p className={`mt-3 ${SOFT_TEXT}`}>{limitReasons[0]}</p>
      ) : (
        <>
          {mode === "manual" && !isClose && (
            <button
              type="button"
              disabled={facts.calories.applying}
              onClick={facts.calories.apply}
              className={`${SOFT_BUTTON} mt-3 w-full`}
            >
              Viser {kcal(advised)} kcal
            </button>
          )}
          {limitReasons.length > 0 && (
            <p className={`mt-2.5 ${SOFT_TEXT}`}>{limitReasons.join(" ")}</p>
          )}
        </>
      )}

      <AutoSwitch
        title="Laisser l'app les ajuster"
        detail={
          mode === "automatic" && cooldown
            ? "Prochain ajustement après la période de stabilisation."
            : "Par petits pas, espacés dans le temps."
        }
        isOn={mode === "automatic"}
        confirmTitle="Laisser l'app ajuster tes calories ?"
        confirmMessage="Elle pourra modifier tes calories visées, jamais d'un grand saut ni tous les jours. Tu reviens en manuel quand tu veux."
        onChange={(isOn) => update.mutate({ mode: isOn ? "automatic" : "manual" })}
      />
      {last && (
        <p className="mt-1 text-[12.5px] text-[#a3a3b3]">
          Dernier changement le {longDate(localDateYMD(new Date(last.created_at)))} :{" "}
          {last.previous_calories != null && `${kcal(last.previous_calories)}, puis `}
          {kcal(last.applied_calories)} kcal.
        </p>
      )}
    </Part>
  );
}

function Figure({
  value,
  label,
  muted = false,
}: {
  value: string;
  label: string;
  muted?: boolean;
}) {
  return (
    <p>
      <span
        className={`block font-card text-[38px] font-extrabold leading-[0.95] ${muted ? "text-[#a3a3b3]" : ""}`}
      >
        {value}
      </span>
      <span className="mt-1 block text-[13px] text-[#a3a3b3]">{label}</span>
    </p>
  );
}
