import { motion } from "framer-motion";
import { CARD_SURFACE, PLAIN_CARD, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { goalBalance } from "@/lib/nutrition/goalBalance";
import { cn } from "@/lib/utils";

type Macros = Record<"calories" | "proteins" | "carbs" | "fats", number>;

const amount = (value: number) => Math.round(value).toLocaleString("fr-FR");

/**
 * Ce qu'il reste à manger. Les protéines passent en premier, en doré : c'est l'objectif manqué le plus
 * souvent (atteint 7 journées complètes sur 20, mesuré le 26/12/2026). Les calories virent au rouge
 * dès qu'elles dépassent.
 */
export function RemainingCard({
  eaten,
  goals,
  loading,
  isPast,
  onSetGoals,
}: {
  eaten: Macros;
  goals: { [K in keyof Macros]: number | null } | null | undefined;
  loading: boolean;
  isPast: boolean;
  onSetGoals: () => void;
}) {
  if (!goals?.calories) {
    if (loading) return <Skeleton className="h-[213px] w-full rounded-3xl" aria-busy="true" />;
    return (
      <section aria-label="Ce que tu as mangé" className={PLAIN_CARD}>
        <p className={SOFT_TEXT}>Déjà mangé</p>
        <p className="mt-1 font-card text-[44px] font-extrabold leading-none">
          {amount(eaten.calories)} <span className="text-2xl font-bold">kcal</span>
        </p>
        <p className={`mt-1 ${SOFT_TEXT}`}>
          {amount(eaten.proteins)} g de protéines, {amount(eaten.carbs)} g de glucides,{" "}
          {amount(eaten.fats)} g de lipides
        </p>
        <button type="button" onClick={onSetGoals} className={`${SOFT_BUTTON} mt-3 w-full`}>
          Définir un objectif
        </button>
      </section>
    );
  }

  const calories = goalBalance(goals.calories, eaten.calories);
  const proteins = goals.proteins ? goalBalance(goals.proteins, eaten.proteins) : null;
  return (
    <section aria-label="Ce qu'il te reste" className={`${CARD_SURFACE} px-[18px] pb-3.5 pt-4`}>
      <h2 className="text-sm font-semibold leading-[18px] text-[#c3c3cf]">
        {isPast ? "Il te restait" : "Il te reste"}
      </h2>
      <div className="mt-2 flex gap-[22px]">
        {proteins ? (
          <Gauge
            value={proteins.left}
            unit="g"
            label="de protéines"
            note={
              proteins.left === 0
                ? `atteint, ${amount(eaten.proteins)} g mangés`
                : `${amount(eaten.proteins)} sur ${amount(goals.proteins!)} g`
            }
            ratio={proteins.ratio}
            tone="gold"
          />
        ) : (
          <Gauge value={eaten.proteins} unit="g" label="de protéines mangées" tone="gold" />
        )}
        <Gauge
          value={calories.over || calories.left}
          unit="kcal"
          label={calories.over ? "de trop" : "à manger"}
          note={`${amount(eaten.calories)} sur ${amount(goals.calories)}`}
          ratio={calories.ratio}
          tone={calories.over ? "over" : "plain"}
        />
      </div>
      <div className="mt-[11px] flex gap-[22px] border-t border-white/[0.09] pt-[9px] text-[13px] leading-[18px] text-[#c3c3cf]">
        <Rest name="de glucides" eaten={eaten.carbs} goal={goals.carbs} />
        <Rest name="de lipides" eaten={eaten.fats} goal={goals.fats} />
      </div>
    </section>
  );
}

const TEXT = { gold: "text-primary-bright", plain: "text-foreground", over: "text-destructive" };
const FILL = { gold: "bg-primary-bright", plain: "bg-foreground", over: "bg-destructive" };

function Gauge({
  value,
  unit,
  label,
  note,
  ratio,
  tone,
}: {
  value: number;
  unit: string;
  label: string;
  /** Absents sans objectif : rien à remplir, rien à comparer. */
  note?: string;
  ratio?: number;
  tone: keyof typeof TEXT;
}) {
  return (
    <div className="min-w-0 flex-1">
      <p className={cn("flex items-baseline gap-[5px] font-card", TEXT[tone])}>
        <span className="text-[min(60px,15vw)] font-extrabold leading-[54px] tracking-[-0.5px]">
          {amount(value)}
        </span>
        <span className="text-2xl font-bold leading-none">{unit}</span>
      </p>
      <p className="mt-1 text-sm font-semibold leading-[18px]">{label}</p>
      {ratio != null && (
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.12]">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${ratio * 100}%` }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className={cn("h-full rounded-full", FILL[tone])}
          />
        </div>
      )}
      {note && <p className="mt-1.5 text-[12.5px] leading-4 text-[#a9a9b8]">{note}</p>}
    </div>
  );
}

function Rest({ name, eaten, goal }: { name: string; eaten: number; goal: number | null }) {
  const balance = goal ? goalBalance(goal, eaten) : null;
  return (
    <p className="flex-1">
      <b className="font-bold text-foreground">
        {amount(balance ? balance.over || balance.left : eaten)} g
      </b>{" "}
      {name}
      {!balance && " mangés"}
      {balance && balance.over > 0 && " en trop"}
    </p>
  );
}
