import { Lock, Unlock } from "lucide-react";
import { AutoSwitch } from "@/components/corps/AutoSwitch";
import { longDate } from "@/components/corps/chartAxis";
import { SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useLastAdjustment, useUpdateMacroStrategyPreference } from "@/hooks/useNutritionGoals";
import type { SanteFacts } from "@/hooks/useSanteFacts";
import { localDateYMD } from "@/lib/dates";
import type { SelectedBodyComposition } from "@/lib/fitness/bodyCompositionForNutrition";
import { formatWeightKg } from "@/lib/fitness/weightLog";
import { cn } from "@/lib/utils";

const MACROS = [
  { label: "protéines", key: "proteins", grams: "proteinsG", lock: "proteinLocked" },
  { label: "glucides", key: "carbs", grams: "carbsG", lock: "carbsLocked" },
  { label: "lipides", key: "fats", grams: "fatsG", lock: "fatLocked" },
] as const;

/** « Tes macros » : ce qui est visé, ce qui est conseillé, et ce que tu verrouilles. */
export function MacrosPanel({ facts: { macros, body } }: { facts: SanteFacts }) {
  const { current, mode, locks, strategy } = macros;
  const update = useUpdateMacroStrategyPreference();
  const { data: last } = useLastAdjustment("macro_goal_adjustments");
  const isAdvised = strategy.proteinsG !== null;

  return (
    <section aria-label="Tes macros">
      <h3 className="mb-2.5 text-[17px] font-extrabold tracking-tight">Tes macros</h3>
      <ul className="grid grid-cols-3 gap-2">
        {MACROS.map(({ label, key, grams, lock }) => {
          const locked = locks[lock];
          const LockIcon = locked ? Lock : Unlock;
          return (
            <li key={key} className="relative rounded-2xl bg-white/[0.05] p-3">
              <p className="font-card text-[28px] font-extrabold leading-[0.95]">
                {current[key] ?? "?"}
                <span className="ml-0.5 text-[16px]">g</span>
              </p>
              <p className="mt-1 text-[12.5px] text-[#a3a3b3]">{label}</p>
              {isAdvised && strategy[grams] !== current[key] && (
                <p className="mt-0.5 text-[12.5px] font-semibold text-primary-bright">
                  {strategy[grams]} conseillés
                </p>
              )}
              <button
                type="button"
                onClick={() => update.mutate({ [lock]: !locked })}
                aria-label={`${locked ? "Déverrouiller" : "Verrouiller"} les ${label}`}
                className={cn(
                  "absolute right-0 top-0 flex h-11 w-9 items-center justify-center active:scale-95",
                  locked ? "text-primary-glow" : "text-[#6d6d7c]",
                )}
              >
                <LockIcon aria-hidden className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        })}
      </ul>

      {!isAdvised
        ? strategy.limitReasons[0] && (
            <p className={`mt-3 ${SOFT_TEXT}`}>{strategy.limitReasons[0]}</p>
          )
        : mode === "manual" &&
          !macros.aligned &&
          !strategy.allMacrosLocked && (
            <button
              type="button"
              disabled={macros.applying}
              onClick={macros.apply}
              className={`${SOFT_BUTTON} mt-3 w-full`}
            >
              Suivre le conseil
            </button>
          )}
      {isAdvised && (
        <p className={`mt-3 ${SOFT_TEXT}`}>
          {strategy.proteinBasis === "lean_mass" && body.composition
            ? `Les protéines suivent ta masse maigre (${formatWeightKg(body.composition.leanMassKg)} kg), les glucides prennent le reste.`
            : "Les protéines suivent ton poids et ton objectif, les glucides prennent le reste."}
          {strategy.locksIncompatible
            ? " Ce que tu as verrouillé dépasse déjà tes calories visées."
            : strategy.limitReasons.length > 0 && ` ${strategy.limitReasons.join(" ")}`}
        </p>
      )}

      <AutoSwitch
        title="Laisser l'app les ajuster"
        detail={
          mode === "automatic" && body.composition && !body.composition.usableForAutomaticAdjustment
            ? notReliableEnough(body.composition)
            : "Ce que tu verrouilles ne bouge jamais."
        }
        isOn={mode === "automatic"}
        confirmTitle="Laisser l'app ajuster tes macros ?"
        confirmMessage="Elles suivront tes calories le jour même. Ce que tu verrouilles ne bouge jamais, et tu reviens en manuel quand tu veux."
        onChange={(isOn) => update.mutate({ mode: isOn ? "automatic" : "manual" })}
      />
      {last && (
        <p className="mt-1 text-[12.5px] text-[#a3a3b3]">
          Dernier changement le {longDate(localDateYMD(new Date(last.created_at)))} :{" "}
          {last.applied_proteins} g de protéines, {last.applied_carbs} g de glucides,{" "}
          {last.applied_fats} g de lipides.
        </p>
      )}
    </section>
  );
}

/** Pourquoi la masse maigre ne pilote pas les protéines automatiques. */
function notReliableEnough({ disagreement, methodsUsed }: SelectedBodyComposition): string {
  if (disagreement) {
    return "Tes estimations de gras ne concordent pas assez pour régler tes protéines.";
  }
  return methodsUsed.includes("measurements")
    ? "Ton estimation de gras n'est pas assez sûre pour régler tes protéines."
    : "Une estimation par photos ne suffit pas pour régler tes protéines.";
}
