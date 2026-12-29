import { useState } from "react";
import { Check, Moon } from "lucide-react";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PLAN_GROUP_IDS,
  PLAN_GROUP_LABELS,
  describeTemplateLoad,
  type PlanDay,
  type PlanDayInput,
  type PlanGroupId,
  type TemplateSummary,
} from "@/lib/fitness/weeklyPlan";
import { cn } from "@/lib/utils";

const ON = "bg-primary-glow text-[#191204]";
const OFF = "bg-white/[0.07] text-foreground";

/**
 * Ce qui se passe un jour de la semaine, chaque semaine : une séance, de simples muscles, repos, ou
 * rien. Un choix s'enregistre aussitôt, sauf les muscles, qu'on coche à plusieurs avant de valider.
 */
export function DayChoices({
  plan,
  templates,
  busy,
  onSave,
}: {
  plan: PlanDay | null;
  /** `null` : pas encore lues, à ne jamais confondre avec « aucune ». */
  templates: readonly TemplateSummary[] | null;
  busy: boolean;
  onSave: (input: PlanDayInput | null) => void;
}) {
  const [groups, setGroups] = useState<PlanGroupId[]>(plan?.kind === "muscles" ? plan.groups : []);
  const toggle = (group: PlanGroupId) =>
    setGroups((chosen) =>
      chosen.includes(group) ? chosen.filter((g) => g !== group) : [...chosen, group],
    );

  return (
    <div className="pb-2">
      <h3 className="mb-2 text-[14.5px] font-bold">Une séance</h3>
      {templates === null ? (
        <Skeleton className="h-12 w-full rounded-2xl" aria-busy="true" />
      ) : templates.length === 0 ? (
        <p className={SOFT_TEXT}>Aucune séance sauvegardée. Le + de « Mes séances » en crée une.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {templates.map((template) => {
            const isChosen = plan?.kind === "template" && plan.templateId === template.id;
            return (
              <li key={template.id}>
                <button
                  type="button"
                  aria-pressed={isChosen}
                  disabled={busy}
                  onClick={() => onSave({ kind: "template", templateId: template.id })}
                  className={cn(
                    "flex min-h-12 w-full items-center gap-2 rounded-2xl px-3.5 py-2 text-left disabled:opacity-60",
                    isChosen ? ON : OFF,
                  )}
                >
                  {isChosen && <Check aria-hidden className="h-4 w-4 shrink-0" strokeWidth={3} />}
                  <span className="min-w-0 flex-1 text-[14.5px] font-semibold leading-tight">
                    {template.name}
                  </span>
                  <span className="shrink-0 text-[12.5px] opacity-75">
                    {describeTemplateLoad(template)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <h3 className="mb-2 mt-5 text-[14.5px] font-bold">Ou seulement des muscles</h3>
      <div className="grid grid-cols-3 gap-1.5">
        {PLAN_GROUP_IDS.map((group) => (
          <button
            key={group}
            type="button"
            aria-pressed={groups.includes(group)}
            onClick={() => toggle(group)}
            className={cn(
              "min-h-11 rounded-2xl px-1 text-[13px] font-semibold",
              groups.includes(group) ? ON : OFF,
            )}
          >
            {PLAN_GROUP_LABELS[group]}
          </button>
        ))}
      </div>
      {groups.length > 0 && (
        <button
          type="button"
          disabled={busy}
          onClick={() => onSave({ kind: "muscles", groups })}
          className={cn(MAIN_BUTTON, "mt-2.5 w-full")}
        >
          Enregistrer ces muscles
        </button>
      )}

      <div className="mt-5 flex gap-2">
        <button
          type="button"
          aria-pressed={plan?.kind === "rest"}
          disabled={busy}
          onClick={() => onSave({ kind: "rest" })}
          className={cn(SOFT_BUTTON, "flex-1 gap-2", plan?.kind === "rest" && ON)}
        >
          <Moon aria-hidden className="h-4 w-4" />
          Jour de repos
        </button>
        {plan !== null && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onSave(null)}
            className={cn(SOFT_BUTTON, "flex-1")}
          >
            Laisser libre
          </button>
        )}
      </div>
    </div>
  );
}
