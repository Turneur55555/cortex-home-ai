import { APP_THEME as theme, glowShadow } from "@/components/rpg/appTheme";
import { BodyHeat } from "@/components/fitness/BodyHeat";
import type { SessionShareFacts } from "@/lib/fitness/sessionShare";
import { shortTonnage } from "@/lib/fitness/strength";
import { describeMinutes } from "@/lib/fitness/weeklyReport";

const ROW_PX = 41;
/** À cette largeur, le corps et sept exercices remplissent l'image ; au-delà, c'est lui qui se resserre. */
const BODY_PX = { base: 250, rows: 7, min: 150, max: 290 };

/**
 * G28 — la carte partageable d'UNE SÉANCE, « la fiche » (choix de Nathan sur maquette, 31/12/2026) : son nom, le
 * corps allumé, ses chiffres, ses exercices. Purement présentationnelle (`lib/fitness/sessionShare.ts`).
 */
export function SessionShareCard({ facts }: { facts: SessionShareFacts }) {
  const { name, when, volumeKg, sets, minutes, families, exercises, hidden } = facts;
  const numbers = [
    ...(volumeKg > 0 ? [[shortTonnage(volumeKg), "soulevées"]] : []),
    [String(sets), sets > 1 ? "séries" : "série"],
    ...(minutes !== null ? [[describeMinutes(minutes), "à la salle"]] : []),
  ];
  const rows = exercises.length + (hidden > 0 ? 1 : 0);
  const body = BODY_PX.base - (rows - BODY_PX.rows) * ROW_PX;
  return (
    <div
      className="relative isolate w-full overflow-hidden rounded-[34px] border border-white/10 px-7 pb-5 pt-8 text-white"
      style={{
        background: [
          `radial-gradient(110% 55% at 50% 0%, ${theme.glow} 0%, transparent 66%)`,
          "#0b0a10",
        ].join(", "),
        boxShadow: glowShadow(theme.glow, -10, 60, -28),
      }}
    >
      <header className="text-center">
        {/* Le nom tient sur une ligne, quelle que soit sa longueur ; la marge du bas garde le « y » entier. */}
        <h2
          className="line-clamp-2 break-words pb-[0.14em] font-card font-black leading-[0.9]"
          style={{ fontSize: Math.min(88, 1000 / name.length) }}
        >
          {name}
        </h2>
        <p className="mt-1 text-[18px] text-white/75">{when}</p>
      </header>

      <div
        className="mx-auto mt-5"
        style={{ width: Math.min(BODY_PX.max, Math.max(BODY_PX.min, body)) }}
      >
        <BodyHeat families={families} />
      </div>

      <dl className="mt-5 flex border-y border-white/10 py-3.5">
        {numbers.map(([value, label], index) => (
          <div
            key={label}
            className={`flex-1 text-center ${index > 0 ? "border-l border-white/10" : ""}`}
          >
            <dd className="font-card text-[42px] font-extrabold leading-none">{value}</dd>
            <dt className="mt-1 text-[14px] text-white/60">{label}</dt>
          </div>
        ))}
      </dl>

      <ul className="mt-2">
        {exercises.map((exercise) => (
          <li
            key={exercise.key}
            className="flex items-center gap-2.5 border-t border-white/10 first:border-t-0"
            style={{ height: ROW_PX }}
          >
            <span
              className="min-w-0 flex-1 truncate font-semibold"
              style={{ fontSize: Math.max(14, Math.min(16, 540 / exercise.name.length)) }}
            >
              {exercise.name}
            </span>
            <span className="shrink-0 text-[14px] text-white/60">{exercise.sets}</span>
            <span
              className="min-w-[74px] shrink-0 whitespace-nowrap text-right font-card text-[26px] font-extrabold leading-none"
              style={{ color: theme.secondary }}
            >
              {exercise.load}
            </span>
          </li>
        ))}
        {hidden > 0 && (
          <li
            className="flex items-center border-t border-white/10 text-[14px] text-white/60"
            style={{ height: ROW_PX }}
          >
            et {hidden} autre{hidden > 1 ? "s" : ""}
          </li>
        )}
      </ul>
    </div>
  );
}
