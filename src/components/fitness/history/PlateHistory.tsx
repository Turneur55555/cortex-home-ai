import { Plus, X } from "lucide-react";
import { FoodItem } from "@/components/fitness/meals/FoodItem";
import { Portal } from "@/components/Portal";
import { CARD_SURFACE } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useMealMonth } from "@/hooks/useMealMonth";
import type { NutritionGoals } from "@/hooks/useNutritionGoals";
import { dayMonth } from "@/lib/fitness/pilot";
import { capitalizeFood } from "@/lib/nutrition/foodFamilies";
import { MONTH_DAYS, type MealMonth } from "@/lib/nutrition/mealMonth";
import { MEAL_LABELS } from "@/lib/nutrition/meals";
import { plateAmount, type Plate } from "@/lib/nutrition/plate";
import { cn } from "@/lib/utils";
import { Basket } from "./Basket";
import { MonthCard } from "./MonthCard";

/** Combien de journées à finir se proposent d'un toucher ; les autres sont dans « Jour par jour ». */
const SHORTCUTS = 3;

/**
 * « Dans ton assiette » (choix de Nathan sur trois maquettes, 30/12/2026) : ce que tu manges vraiment sur trente jours,
 * d'où viennent tes calories, et les journées à finir, qui se complètent d'ici.
 */
export function PlateHistory({
  goals,
  onOpenDay,
  onClose,
}: {
  goals: NutritionGoals | null | undefined;
  onOpenDay: (date: string) => void;
  onClose: () => void;
}) {
  useBodyScrollLock();
  const { month, plate } = useMealMonth();
  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Dans ton assiette"
        className="fixed inset-0 z-40 bg-background animate-in fade-in duration-200"
        // Un clic traverse les portails React : il ne doit jamais agir sur l'écran du dessous.
        onClick={(event) => event.stopPropagation()}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[500px] bg-gradient-glow opacity-60"
        />
        <div
          className="relative mx-auto h-full w-full max-w-[430px] overflow-y-auto overflow-x-hidden overscroll-contain px-4"
          style={{
            paddingTop: "max(1rem, calc(env(safe-area-inset-top) + 0.375rem))",
            paddingBottom: "calc(2rem + env(safe-area-inset-bottom))",
          }}
        >
          <header className="flex items-start justify-between gap-3 px-1">
            <div>
              <h1 className="font-card text-[40px] font-extrabold leading-none">
                Dans ton assiette
              </h1>
              <p className="mt-1.5 text-[14px] text-[#c3c3cf]">Les {MONTH_DAYS} derniers jours</p>
            </div>
            <button
              type="button"
              aria-label="Fermer"
              onClick={onClose}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.09] active:scale-95"
            >
              <X aria-hidden className="h-5 w-5" />
            </button>
          </header>

          {!plate || !month ? (
            <div aria-busy="true" className="mt-6 flex flex-col gap-4">
              <Skeleton className="h-[300px] w-full rounded-3xl" />
              <Skeleton className="h-[150px] w-full rounded-3xl" />
              <Skeleton className="h-[300px] w-full rounded-3xl" />
            </div>
          ) : (
            <div className="mt-2 flex flex-col gap-3.5">
              {plate.sources.length > 0 ? (
                <Basket plate={plate} />
              ) : (
                <p className="px-1 py-10 text-center text-[15px] leading-snug text-[#c3c3cf]">
                  Rien de noté ces {MONTH_DAYS} derniers jours. Ton prochain repas arrive ici.
                </p>
              )}
              <ToFinish month={month} onOpenDay={onOpenDay} />
              {plate.sources.length > 0 && <Sources plate={plate} />}
              <MonthCard month={month} goals={goals} onOpenDay={onOpenDay} />
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}

/** « C'est le dîner qui manque » : les journées à finir, la plus récente d'abord. */
function ToFinish({
  month: { toFinish, missing },
  onOpenDay,
}: {
  month: MealMonth;
  onOpenDay: (date: string) => void;
}) {
  const count = toFinish.length;
  if (count === 0) return null;
  const title = missing
    ? `C'est le ${MEAL_LABELS[missing.meal].toLowerCase()} qui manque`
    : `${count} journées à finir`;
  const awaiting = missing?.days ?? toFinish;
  const detail = !missing
    ? "Il leur manque le déjeuner, le dîner, ou les deux."
    : count === 1
      ? "Ta seule journée à finir n'attend que lui."
      : `${awaiting.length === count ? `Tes ${count}` : `${awaiting.length} des ${count}`} journées à finir n'attendent que lui.`;
  return (
    <section
      aria-label="Journées à finir"
      className="rounded-3xl border border-warning/50 bg-[color-mix(in_oklab,var(--warning)_9%,#0b0a10)] p-4"
    >
      <h2 className="font-card text-[25px] font-extrabold leading-tight">{title}</h2>
      <p className="mt-0.5 text-[14px] leading-snug text-[#d6cfc2]">{detail}</p>
      <div className="mt-3 flex gap-2">
        {awaiting.slice(0, SHORTCUTS).map(({ date }) => (
          <button
            key={date}
            type="button"
            aria-label={`Finir le ${dayMonth(date)}`}
            onClick={() => onOpenDay(date)}
            className="flex h-11 flex-1 items-center justify-center gap-1 rounded-[15px] bg-white/10 text-[14px] font-semibold active:scale-[0.98]"
          >
            <Plus aria-hidden className="h-4 w-4 text-primary-glow" strokeWidth={3} />
            {dayMonth(date, "short")}
          </button>
        ))}
      </div>
    </section>
  );
}

function Sources({ plate: { sources, dense } }: { plate: Plate }) {
  const [top] = sources;
  return (
    <>
      <section
        aria-label="D'où viennent tes calories"
        className={cn(CARD_SURFACE, "px-4 pb-2 pt-4")}
      >
        <h2 className="mb-1.5 font-card text-[25px] font-extrabold leading-none">
          D'où viennent tes calories
        </h2>
        <ul>
          {sources.map((food) => {
            const { label, family, calories } = food;
            const isDense = food === dense?.food;
            return (
              <li key={label} className="flex h-[43px] items-center gap-2.5">
                <FoodItem drawing={family} size={31} />
                <div className="min-w-0 flex-1">
                  <p className="flex justify-between gap-3 text-[14px] font-semibold leading-tight">
                    <span className="truncate">{capitalizeFood(label)}</span>
                    <span className="font-card text-[19px] font-extrabold leading-[17px]">
                      {Math.round(calories).toLocaleString("fr-FR")}
                      <span className="sr-only"> kcal</span>
                    </span>
                  </p>
                  <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        isDense ? "bg-warning" : "bg-primary-bright",
                      )}
                      style={{ width: `${(calories / top.calories) * 100}%` }}
                    />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      {dense && (
        <p className="px-3 text-center text-[14px] leading-snug text-[#d6d2c6]">
          <b className="text-warning">{quantity(dense.food)}</b> apportent plus de calories que{" "}
          {quantity(dense.than)}.
        </p>
      )}
    </>
  );
}

const quantity = (food: Plate["sources"][number]) => {
  const { amount, name } = plateAmount(food);
  return `${amount} ${name}`;
};
