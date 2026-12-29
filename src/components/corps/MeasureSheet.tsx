import { useMemo, useState } from "react";
import { History } from "lucide-react";
import { longDate, shortDate } from "@/components/corps/chartAxis";
import { MeasureChart } from "@/components/corps/MeasureChart";
import { MeasureForm } from "@/components/corps/MeasureForm";
import { WeighInEntry } from "@/components/corps/WeighInEntry";
import { Segmented } from "@/components/fitness/GoalPickers";
import { DragSheet } from "@/components/shared/DragSheet";
import { Row } from "@/components/shared/Rows";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import { addDaysYMD } from "@/lib/dates";
import { MEASURES, OTHER_SIDE, type MeasureField } from "@/lib/fitness/bodyMeasures";
import { formatSignedKg, formatWeightKg, measureSeries } from "@/lib/fitness/weightLog";
import type { Tables } from "@/integrations/supabase/types";

const PERIODS = { month: "1 mois", quarter: "3 mois", all: "Tout" } as const;
type Period = keyof typeof PERIODS;
const PERIOD_DAYS: Record<Period, number | null> = { month: 30, quarter: 90, all: null };
const RECENT = 5;
const SIDES = { left: "Gauche", right: "Droite" } as const;

/** Une mesure : la noter, sa courbe, ses dernières valeurs. */
export function MeasureSheet({
  field,
  rows,
  today,
  onChange,
  onHistory,
  onClose,
}: {
  /** `null` : fermée. */
  field: MeasureField | null;
  rows: ReadonlyArray<Tables<"body_tracking">>;
  today: string;
  /** L'autre bras, l'autre cuisse. */
  onChange: (field: MeasureField) => void;
  onHistory: () => void;
  onClose: () => void;
}) {
  const definition = field && MEASURES[field];
  const last = useMemo(
    () => (field ? measureSeries(rows, field).at(-1) : undefined),
    [field, rows],
  );
  return (
    <DragSheet
      open={field !== null}
      title={definition?.label ?? ""}
      subtitle={
        last && definition
          ? `${formatWeightKg(last.value)} ${definition.unit} le ${longDate(last.date)}`
          : "Pas encore mesuré"
      }
      onClose={onClose}
    >
      {field && (
        <Body key={field} field={field} rows={rows} today={today} onChange={onChange}>
          <Row icon={History} title="Toutes mes mesures" onClick={onHistory} />
        </Body>
      )}
    </DragSheet>
  );
}

function Body({
  field,
  rows,
  today,
  onChange,
  children,
}: {
  field: MeasureField;
  rows: ReadonlyArray<Tables<"body_tracking">>;
  today: string;
  onChange: (field: MeasureField) => void;
  children: React.ReactNode;
}) {
  const { label, unit, hint } = MEASURES[field];
  const values = useMemo(() => measureSeries(rows, field), [rows, field]);
  const [period, setPeriod] = useState<Period>("quarter");
  const last = values.at(-1);
  const other = OTHER_SIDE[field];

  const within = (choice: Period) => {
    const days = PERIOD_DAYS[choice];
    return days === null ? values : values.filter(({ date }) => date >= addDaysYMD(today, -days));
  };
  // Une période ne se propose que si elle trace une courbe : deux valeurs au moins.
  const periods = (Object.keys(PERIODS) as Period[]).filter((choice) => within(choice).length > 1);
  const shown = periods.includes(period) ? period : "all";
  const recent = values.slice(-RECENT - 1);

  return (
    <div className="flex flex-col gap-4 pb-3">
      {other && (
        <Segmented
          options={SIDES}
          value={field.startsWith("left") ? "left" : "right"}
          onChange={(side) => {
            if (!field.startsWith(side)) onChange(other);
          }}
        />
      )}
      {field === "weight" && last ? (
        <div className="flex justify-center">
          <WeighInEntry lastWeightKg={last.value} today={today} />
        </div>
      ) : (
        <MeasureForm field={field} last={last ?? null} today={today} />
      )}
      <p className={SOFT_TEXT}>{hint}</p>

      {values.length > 1 && (
        <div>
          {periods.length > 1 && (
            <Segmented
              options={
                Object.fromEntries(periods.map((choice) => [choice, PERIODS[choice]])) as Partial<
                  Record<Period, string>
                >
              }
              value={shown}
              onChange={setPeriod}
            />
          )}
          <MeasureChart name={label} unit={unit} values={within(shown)} today={today} />
        </div>
      )}

      {recent.length > 0 && (
        <ul aria-label="Dernières valeurs">
          {recent
            .map((value, index) => ({ ...value, before: recent[index - 1] }))
            .slice(-RECENT)
            .reverse()
            .map(({ date, value, before }) => (
              <li
                key={date}
                className="flex min-h-[44px] items-center gap-3 border-t border-white/[0.07]"
              >
                <span className="flex-1 text-[14px] text-[#c3c3cf]">{shortDate(date)}</span>
                {before && (
                  <span className="text-[12.5px] text-[#a3a3b3]">
                    {formatSignedKg(value - before.value)}
                  </span>
                )}
                <span className="min-w-[76px] text-right font-card text-[23px] font-extrabold leading-none">
                  {formatWeightKg(value)}{" "}
                  <span className="text-[15px] font-bold text-[#a3a3b3]">{unit}</span>
                </span>
              </li>
            ))}
          <li className="border-t border-white/[0.07]">{children}</li>
        </ul>
      )}
    </div>
  );
}
