import { APP_THEME as theme, glowShadow } from "@/components/rpg/appTheme";
import { BodyHeat } from "@/components/fitness/BodyHeat";
import { shortTonnage } from "@/lib/fitness/strength";
import type { HeatedFamily } from "@/lib/fitness/weekBoard";
import { describeMinutes, type WeeklyReport } from "@/lib/fitness/weeklyReport";

/** Combien de records on nomme sur l'image : une carte reste une carte, pas une liste. */
const MAX_RECORDS = 3;

/**
 * G28 — la carte partageable d'UNE SEMAINE, rendue dans le cadre d'export 9:16 : la même semaine que
 * dans les Chroniques, le corps allumé compris.
 *
 * Purement présentationnelle, et que des faits : rien n'est recalculé ici. Un bloc dont le fait manque
 * n'apparaît pas (ni volume nul, ni durée inconnue), et une baisse ne se partage pas.
 */
export function WeekShareCard({
  report,
  families,
}: {
  report: WeeklyReport;
  families: readonly HeatedFamily[];
}) {
  const facts = [
    ...(report.volumeKg > 0 ? [[shortTonnage(report.volumeKg), "soulevées"]] : []),
    [String(report.sets), report.sets > 1 ? "séries" : "série"],
    ...(report.minutes !== null ? [[describeMinutes(report.minutes), "à la salle"]] : []),
  ];
  const shown = report.records.slice(0, MAX_RECORDS);
  const hidden = report.records.length - shown.length;
  const isRemarkable = report.headline !== "Ta semaine";

  return (
    <div
      className="relative isolate w-full overflow-hidden rounded-[34px] border border-white/10 px-7 pb-8 pt-9 text-white"
      style={{
        background: [
          `radial-gradient(110% 55% at 50% 0%, ${theme.glow} 0%, transparent 66%)`,
          "#0b0a10",
        ].join(", "),
        boxShadow: glowShadow(theme.glow, -10, 60, -28),
      }}
    >
      <header className="text-center">
        <h2 className="font-card text-[88px] font-black leading-[0.86]">
          Semaine {report.weekNumber}
        </h2>
        <p className="mt-3 text-[18px] text-white/75">{report.range}</p>
        {isRemarkable && (
          <p className="mt-1.5 text-[18px] font-bold" style={{ color: theme.secondary }}>
            {report.headline}
          </p>
        )}
      </header>

      <div className="mx-auto mt-7 w-[290px]">
        <BodyHeat families={families} />
      </div>

      <dl className="mt-7 flex border-y border-white/10 py-4">
        {facts.map(([value, label], index) => (
          <div
            key={label}
            className={`flex-1 text-center ${index > 0 ? "border-l border-white/10" : ""}`}
          >
            <dd className="font-card text-[42px] font-extrabold leading-none">{value}</dd>
            <dt className="mt-1 text-[14px] text-white/60">{label}</dt>
          </div>
        ))}
      </dl>

      {shown.length > 0 && (
        <section aria-label="Records battus" className="mt-5">
          <p className="text-[17px] font-extrabold">
            {report.records.length} record{report.records.length > 1 ? "s" : ""} battu
            {report.records.length > 1 ? "s" : ""}
          </p>
          <ul className="mt-2">
            {shown.map((record) => (
              <li
                key={record.key}
                className="flex items-baseline justify-between gap-3 border-t border-white/10 py-2 text-[16px]"
              >
                <span className="min-w-0 truncate font-semibold first-letter:uppercase">
                  {record.name}
                </span>
                <span
                  className="shrink-0 font-card text-[28px] font-extrabold leading-none"
                  style={{ color: theme.secondary }}
                >
                  {record.weight.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg
                </span>
              </li>
            ))}
          </ul>
          {hidden > 0 && (
            <p className="mt-1 text-[14px] text-white/60">
              et {hidden} autre{hidden > 1 ? "s" : ""}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
