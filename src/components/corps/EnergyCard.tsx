import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { longDate } from "@/components/corps/chartAxis";
import { CARD_SURFACE, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import type { Corps } from "@/hooks/useCorps";
import type { IntakeReading } from "@/lib/fitness/bodyBoard";
import { cn } from "@/lib/utils";

const french = (value: number) => value.toLocaleString("fr-FR");

const MACROS = [
  { key: "proteins", name: "protéines", kcalPerG: 4, color: "bg-[#efc436] text-[#191204]" },
  { key: "carbs", name: "glucides", kcalPerG: 4, color: "bg-[#8d6a1b]" },
  { key: "fats", name: "lipides", kcalPerG: 9, color: "bg-heat-1" },
] as const;

/**
 * « Ton énergie » : ce que tu vises, ce que tu brûles, et ce que ta balance dit que tu manges, à la même
 * échelle. L'écart entre le premier et le dernier se voit avant de se lire.
 */
export function EnergyCard({
  corps,
  onOpenGoal,
  onCompleteProfile,
}: {
  corps: Corps;
  onOpenGoal: () => void;
  onCompleteProfile: () => void;
}) {
  const { facts, needsKcal, intake, intakeReading, energyLoading } = corps;
  const { calories, energy, macros, profile } = facts;
  if (energyLoading) {
    return <Skeleton aria-busy="true" className="mt-7 h-[330px] w-full rounded-3xl" />;
  }
  const target = calories.goal;
  const longest = Math.max(target ?? 0, needsKcal ?? 0, intakeReading ? intake!.kcal : 0, 1);
  const width = (kcal: number) => `${(kcal / longest) * 100}%`;
  const rest = energy.bmr === null ? null : Math.round(energy.bmr / 10) * 10;
  const parts = MACROS.flatMap(({ key, name, kcalPerG, color }) => {
    const grams = macros.current[key];
    return grams ? [{ value: `${french(grams)} g`, name, kcal: grams * kcalPerG, color }] : [];
  });

  return (
    <section aria-labelledby="ton-energie" className={`mt-7 p-[18px] ${CARD_SURFACE}`}>
      <button
        type="button"
        onClick={onOpenGoal}
        className="-my-2 flex min-h-11 w-full items-center justify-between text-left active:opacity-70"
      >
        <h2 id="ton-energie" className="text-[19px] font-extrabold tracking-tight">
          Ton énergie
        </h2>
        <ChevronRight aria-hidden className="h-4 w-4 text-[#a9a9b8]" />
      </button>

      {target === null ? (
        <button type="button" onClick={onOpenGoal} className={`${SOFT_BUTTON} mt-3 w-full`}>
          Choisir mes calories
        </button>
      ) : (
        <Line name="Tu vises" value={french(target)}>
          {parts.length === MACROS.length && (
            <Bar
              width={width(target)}
              parts={parts}
              total={parts.reduce((sum, part) => sum + part.kcal, 0)}
            />
          )}
        </Line>
      )}

      {needsKcal === null || rest === null ? (
        <div className="mt-4">
          <p className={SOFT_TEXT}>
            {profile.incomplete
              ? "Il manque ton âge ou ton sexe pour estimer ce que tu brûles."
              : "Il manque ton niveau d'activité, ta taille ou une pesée pour estimer ce que tu brûles."}
          </p>
          <button
            type="button"
            onClick={onCompleteProfile}
            className={`${SOFT_BUTTON} mt-3 w-full`}
          >
            Compléter
          </button>
        </div>
      ) : (
        <Line name="Tu brûles" value={`≈ ${french(needsKcal)}`}>
          <Bar
            width={width(needsKcal)}
            total={needsKcal}
            parts={[
              { value: french(rest), name: "au repos", kcal: rest, color: "bg-[#55535f]" },
              {
                value: french(needsKcal - rest),
                name: "en bougeant",
                kcal: needsKcal - rest,
                color: "bg-[#6e6c78]",
              },
            ]}
          />
        </Line>
      )}

      {intakeReading && intake && (
        <Line
          name="Ta balance dit que tu manges"
          value={`≈ ${french(intake.kcal)}`}
          attention={intakeReading.kind !== "match"}
        >
          <span
            className={cn(
              "mt-2 block h-[30px] rounded-[6px] border-[1.5px]",
              intakeReading.kind === "match"
                ? "border-emerald-400 bg-emerald-400/20"
                : "border-warning bg-[repeating-linear-gradient(115deg,color-mix(in_oklab,var(--warning)_33%,transparent)_0_5px,color-mix(in_oklab,var(--warning)_13%,transparent)_5px_10px)]",
            )}
            style={{ width: width(intake.kcal) }}
          />
          <p className="mt-3.5 text-[14px] leading-[1.45] text-[#c3c3cf]">
            <Reading reading={intakeReading} />
          </p>
          <p className="mt-1 text-[12.5px] text-[#a3a3b3]">
            D'après tes pesées depuis le {longDate(intake.from)}.
          </p>
        </Line>
      )}
    </section>
  );
}

function Reading({ reading }: { reading: IntakeReading }) {
  switch (reading.kind) {
    case "match":
      return <b className="text-foreground">Ta balance confirme tes calories.</b>;
    case "less":
      return (
        <>
          <b className="text-foreground">Tu manges moins que prévu.</b> Ton poids baisse plus vite
          que tes calories visées ne le disent.
        </>
      );
    case "unlogged":
      return (
        <>
          <b className="text-foreground">L'écart est dans les jours non notés :</b>{" "}
          {reading.missing} sur les {reading.days} derniers.
        </>
      );
    case "portions":
      return (
        <>
          <b className="text-foreground">Tes journées sont notées :</b> l'écart vient des portions,
          ou d'une dépense plus basse que prévu.
        </>
      );
  }
}

function Line({
  name,
  value,
  attention = false,
  children,
}: {
  name: string;
  value: string;
  attention?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mt-3.5 first-of-type:mt-3">
      <p className="flex items-center justify-between gap-3">
        <b className="text-[14.5px]">{name}</b>
        <span
          className={cn(
            "whitespace-nowrap font-card text-[30px] font-extrabold leading-[0.95]",
            attention && "text-warning",
          )}
        >
          {value}
          <span className="sr-only"> kcal par jour</span>
        </span>
      </p>
      {children}
    </div>
  );
}

function Bar({
  width,
  parts,
  total,
}: {
  width: string;
  parts: ReadonlyArray<{ value: string; name: string; kcal: number; color: string }>;
  total: number;
}) {
  return (
    <div className="mt-2 flex gap-0.5" style={{ width }}>
      {parts.map(({ value, name, kcal, color }) => (
        <span key={name} className="min-w-0" style={{ flexBasis: `${(kcal / total) * 100}%` }}>
          <span
            className={cn(
              "flex h-[30px] items-center overflow-hidden whitespace-nowrap rounded-[6px] pl-2 text-[13.5px] font-bold",
              color,
            )}
          >
            {value}
          </span>
          <span className="mt-1 block whitespace-nowrap pl-px text-[12px] text-[#a3a3b3]">
            {name}
          </span>
        </span>
      ))}
    </div>
  );
}
