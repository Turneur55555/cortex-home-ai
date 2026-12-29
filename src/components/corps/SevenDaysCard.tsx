import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Play, Plus } from "lucide-react";
import { CARD_SURFACE } from "@/components/shared/noteStyles";
import {
  useAllSupplements,
  useSetIntake,
  useSupplementIntakes,
  useUpdateSupplement,
} from "@/hooks/use-supplements";
import { useTrainingHistory } from "@/hooks/use-fitness";
import type { Corps } from "@/hooks/useCorps";
import { buildHabitRows, lastSevenDays, type HabitRow } from "@/lib/fitness/sevenDays";
import { doseOf } from "@/lib/nutrition/supplements";
import { cn } from "@/lib/utils";

const GRID = "grid grid-cols-[118px_repeat(7,minmax(0,1fr))_20px] items-center gap-1";
const LABEL =
  "flex min-h-[34px] w-full items-center whitespace-nowrap text-left text-[13px] font-semibold tracking-[-0.01em] text-[#e4e4ec] active:opacity-70";
/** Moins de trois jours sur sept : c'est la ligne à travailler. */
const FEW_DAYS = 3;

const weekday = (date: string, style: "narrow" | "long") =>
  new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: style });

/**
 * « Tes 7 derniers jours » : une ligne par habitude, les compléments compris. Une case de complément se
 * touche pour la noter après coup ; un nom ouvre son détail.
 */
export function SevenDaysCard({
  corps: { today, meals, loggedDates, weights, measured, facts },
  onOpenMeals,
  onOpenWeight,
  onOpenSupplement,
}: {
  corps: Corps;
  onOpenMeals: () => void;
  onOpenWeight: () => void;
  /** `null` : un nouveau complément. */
  onOpenSupplement: (id: string | null) => void;
}) {
  const { data: sessions } = useTrainingHistory();
  const { data: supplements } = useAllSupplements();
  const { data: intakes } = useSupplementIntakes();
  const setIntake = useSetIntake();
  const update = useUpdateSupplement();
  const dates = lastSevenDays(today);
  const proteinGoalG = facts.macros.current.proteins;

  const rows = buildHabitRows({
    today,
    sessionDates: sessions
      ? new Set(sessions.filter((s) => s.status === "completed").map((s) => s.date))
      : null,
    completeDates: loggedDates,
    meals,
    proteinGoalG,
    weighInDates: measured ? new Set(weights.map(({ date }) => date)) : null,
  });
  const labels: Record<HabitRow["id"], ReactNode> = {
    sessions: (
      <Link to="/chroniques" className={LABEL}>
        Séance
      </Link>
    ),
    meals: (
      <button type="button" onClick={onOpenMeals} className={LABEL}>
        Repas notés
      </button>
    ),
    proteins: (
      <Link to="/nutrition" className={LABEL}>
        {proteinGoalG} g de protéines
      </Link>
    ),
    weighIns: (
      <button type="button" onClick={onOpenWeight} className={LABEL}>
        Pesée
      </button>
    ),
  };
  const active = supplements?.filter((supplement) => supplement.is_active) ?? [];
  const paused = supplements?.filter((supplement) => !supplement.is_active) ?? [];
  const takenOn = intakes ? new Set(intakes.map((i) => `${i.supplement_id} ${i.date}`)) : null;

  return (
    <section
      id="habitudes"
      aria-labelledby="sept-jours"
      className={`mt-3.5 scroll-mt-6 px-4 py-[18px] ${CARD_SURFACE}`}
    >
      <h2 id="sept-jours" className="mb-2.5 text-[19px] font-extrabold tracking-tight">
        Tes 7 derniers jours
      </h2>
      <div aria-hidden className={`${GRID} h-[22px]`}>
        <span />
        {dates.map((date) => (
          <span
            key={date}
            className={cn(
              "text-center text-[11.5px] font-semibold uppercase",
              date === today ? "text-primary-glow" : "text-[#a3a3b3]",
            )}
          >
            {weekday(date, "narrow")}
          </span>
        ))}
        <span />
      </div>
      {rows.map(({ id, days }) => (
        <div key={id} className={`${GRID} min-h-[34px]`}>
          {labels[id]}
          {dates.map((date, index) => (
            <Cell key={date} done={days && days[index]} isToday={date === today} />
          ))}
          <Count days={days} />
        </div>
      ))}
      {active.map((supplement) => {
        const days = takenOn && dates.map((date) => takenOn.has(`${supplement.id} ${date}`));
        return (
          <div key={supplement.id} className={`${GRID} min-h-[34px]`}>
            <button type="button" onClick={() => onOpenSupplement(supplement.id)} className={LABEL}>
              <span className="truncate">
                {[supplement.name, doseOf(supplement)].filter(Boolean).join(", ")}
              </span>
            </button>
            {dates.map((date, index) => {
              const taken = days !== null && days[index];
              return (
                <button
                  key={date}
                  type="button"
                  aria-pressed={taken}
                  aria-label={`${supplement.name}, ${weekday(date, "long")}`}
                  disabled={days === null}
                  onClick={() =>
                    setIntake.mutate({ supplement_id: supplement.id, date, taken: !taken })
                  }
                  className="-mx-0.5 flex h-[34px] items-center px-0.5 active:scale-95"
                >
                  <Cell done={days && taken} isToday={date === today} />
                </button>
              );
            })}
            <Count days={days} />
          </div>
        );
      })}

      {paused.length > 0 && (
        <p className="mt-4 text-[12.5px] text-[#a3a3b3]">En pause, touche pour reprendre</p>
      )}
      <ul className="mt-3 flex flex-wrap gap-2">
        {paused.map((supplement) => (
          <li key={supplement.id}>
            <button
              type="button"
              disabled={update.isPending}
              onClick={() => update.mutate({ id: supplement.id, patch: { is_active: true } })}
              className={CHIP}
            >
              <Play aria-hidden className="h-[13px] w-[13px]" />
              {supplement.name}
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            aria-label="Ajouter un complément"
            onClick={() => onOpenSupplement(null)}
            className={`${CHIP} text-foreground`}
          >
            <Plus aria-hidden className="h-[15px] w-[15px]" />
            {supplements?.length === 0 && "Un complément"}
          </button>
        </li>
      </ul>
    </section>
  );
}

const CHIP =
  "relative flex h-9 items-center gap-1.5 rounded-xl bg-white/[0.07] px-3 text-[13px] font-semibold text-[#c3c3cf] after:absolute after:-inset-1 active:scale-[0.97]";

/** Un jour : fait, pas fait, pas encore (aujourd'hui), ou pas lu (`null`). */
function Cell({ done, isToday }: { done: boolean | null; isToday: boolean }) {
  return (
    <span
      className={cn(
        "flex h-[22px] w-full items-center justify-center rounded-[7px]",
        done
          ? "bg-[linear-gradient(120deg,var(--primary),var(--primary-glow))] text-[#191204]"
          : isToday
            ? "border border-dashed border-white/25"
            : "bg-[#25242d]",
        done === null && "animate-pulse",
      )}
    >
      {done && <Check aria-hidden className="h-[13px] w-[13px]" strokeWidth={3.4} />}
    </span>
  );
}

function Count({ days }: { days: readonly boolean[] | null }) {
  if (days === null) return <span />;
  const count = days.filter(Boolean).length;
  return (
    <span
      className={cn(
        "text-right font-card text-[22px] font-extrabold leading-none",
        count < FEW_DAYS && "text-warning",
      )}
    >
      {count}
      <span className="sr-only"> jour{count > 1 && "s"} sur 7</span>
    </span>
  );
}
