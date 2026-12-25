import { motion } from "framer-motion";
import { Lock } from "lucide-react";
import {
  PLAYER_GROUP_CODES,
  formatKgRepsFr,
  formatPoints,
  type Fight,
  type StatChange,
} from "@/lib/fitness/rpg/playerCard";

const EASE = [0.22, 1, 0.36, 1] as const;
const RED = "#ef4b4f";
const BLUE = "#5b84ff";

const VERDICT: Record<Fight["result"], { label: string; color: string }> = {
  V: { label: "VICTOIRE", color: "#6ee7b7" },
  N: { label: "MATCH NUL", color: "#fff6dc" },
  D: { label: "DÉFAITE", color: "#fda4af" },
};

const ROUND_CHIP = {
  win: { label: "gagné", cls: "bg-emerald-400/15 text-emerald-300" },
  draw: { label: "nul", cls: "bg-amber-300/15 text-amber-200" },
  loss: { label: "perdu", cls: "bg-rose-400/15 text-rose-300" },
} as const;

function fr(ymd: string) {
  const [, m, d] = ymd.split("-");
  return `${d}/${m}`;
}

/**
 * LE COMBAT CONTRE TON FANTÔME — cœur de l'écran de fin de séance (choix de Nathan, 15/12/2026).
 * Ta séance contre la précédente du même nom : un exercice = un round, en points
 * (`lib/fitness/rpg/playerCard.ts`). Une défaite ne fait jamais baisser une stat ; elle est dite
 * sans dramatiser. Sous le verdict : ce que la séance a fait bouger sur ta carte.
 */
export function GhostFightPanel({
  fight,
  changes,
  pseudo,
  avatarUrl,
}: {
  fight: Fight;
  changes: StatChange[];
  pseudo: string;
  avatarUrl: string | null;
}) {
  const verdict = VERDICT[fight.result];
  const name = pseudo.toUpperCase();
  return (
    <div className="relative">
      <p className="text-center text-[12px] text-white/55">
        {fight.name || "Ta séance"} : <b className="font-semibold text-white/85">toi</b> contre{" "}
        <b className="font-semibold text-white/85">ton fantôme du {fr(fight.ghostDate)}</b>
      </p>
      <div className="font-poster mt-1 flex items-center justify-center gap-2 text-[30px] leading-none tracking-[0.02em]">
        <span
          className="max-w-[40%] truncate"
          style={{ color: RED, textShadow: "0 0 18px rgba(239,75,79,.5)" }}
        >
          {name}
        </span>
        <span className="text-[15px] text-white/70">vs</span>
        <span
          className="max-w-[40%] truncate text-transparent"
          style={{ WebkitTextStroke: `1.2px ${BLUE}`, textShadow: "0 0 14px rgba(91,132,255,.4)" }}
        >
          {name}
        </span>
      </div>

      {avatarUrl && (
        <div className="relative mx-auto mt-2 flex h-[104px] justify-between px-2" aria-hidden>
          <img
            src={avatarUrl}
            alt=""
            className="h-[110px] w-[110px] object-cover"
            style={{
              WebkitMaskImage: "radial-gradient(closest-side, #000 60%, transparent 100%)",
              maskImage: "radial-gradient(closest-side, #000 60%, transparent 100%)",
            }}
          />
          <img
            src={avatarUrl}
            alt=""
            className="h-[110px] w-[110px] -scale-x-100 object-cover opacity-60"
            style={{
              filter: "grayscale(1) sepia(1) hue-rotate(185deg) saturate(2.4) brightness(.95)",
              WebkitMaskImage: "radial-gradient(closest-side, #000 60%, transparent 100%)",
              maskImage: "radial-gradient(closest-side, #000 60%, transparent 100%)",
            }}
          />
        </div>
      )}

      <ul className="mt-2">
        {fight.rounds.map((r, i) => {
          const chip = ROUND_CHIP[r.result];
          return (
            <li
              key={i}
              className="grid h-[44px] grid-cols-[72px_1fr_72px] items-center border-t border-white/[0.06] last:border-b"
            >
              <span className="leading-none">
                <span className="font-card block text-[17px] font-bold text-[#ffd2d3]">
                  {formatPoints(r.me.points)}
                </span>
                <span className="text-[9.5px] text-white/45">{formatKgRepsFr(r.me)}</span>
              </span>
              <span className="min-w-0 text-center">
                <span className="block truncate text-[11.5px] font-semibold text-white/90">
                  <span className="font-card mr-1 text-[11px] text-white/40">R{i + 1}</span>
                  {r.name}
                </span>
                <span
                  className={`mt-0.5 inline-block rounded px-1.5 text-[9.5px] font-bold ${chip.cls}`}
                >
                  {chip.label}
                </span>
              </span>
              <span className="text-right leading-none">
                <span className="font-card block text-[17px] font-bold text-[#cbd7ff]">
                  {formatPoints(r.ghost.points)}
                </span>
                <span className="text-[9.5px] text-white/45">{formatKgRepsFr(r.ghost)}</span>
              </span>
            </li>
          );
        })}
      </ul>

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.35, duration: 0.5, ease: EASE }}
        className="mt-3 text-center"
      >
        <p
          className="font-poster text-[40px] leading-none tracking-[0.03em]"
          style={{ color: verdict.color, textShadow: "0 0 24px rgba(250,204,21,.3)" }}
        >
          {verdict.label}
        </p>
        <p className="mt-1.5 text-[12.5px] leading-snug text-white/75">
          {fight.wins} gagné{fight.wins > 1 ? "s" : ""}, {fight.draws} nul
          {fight.draws > 1 ? "s" : ""}, {fight.losses} perdu{fight.losses > 1 ? "s" : ""}.{" "}
          {fight.result === "V"
            ? "Ton fantôme recule."
            : fight.result === "D"
              ? "Ton fantôme gagne cette fois. Aucune stat ne baisse."
              : fight.drawStreak >= 2
                ? `${fight.drawStreak}e nul d'affilée. Un seul round gagné suffit : +1 rep.`
                : "Un seul round gagné suffit : +1 rep."}
        </p>
      </motion.div>

      <StatChanges changes={changes} />
    </div>
  );
}

/** Ce que la séance a fait bouger sur la carte : une pastille par groupe travaillé. */
export function StatChanges({ changes }: { changes: StatChange[] }) {
  if (changes.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-wrap justify-center gap-1.5">
      {changes.map((c) => (
        <li
          key={c.group}
          className={`font-card flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-bold tracking-wide ${
            c.after > c.before
              ? "bg-emerald-400/15 text-emerald-300"
              : "bg-white/[0.06] text-white/75"
          }`}
        >
          {PLAYER_GROUP_CODES[c.group]}{" "}
          {c.after > c.before ? (
            <>
              {c.before} → {c.after}
              {c.broke && <span className="text-[10.5px] font-semibold">palier percé</span>}
            </>
          ) : c.lockedAfter ? (
            <>
              {c.after} <Lock className="h-2.5 w-2.5" aria-label="palier à percer" />
            </>
          ) : (
            <>
              {c.after}{" "}
              <span className="text-[10.5px] font-semibold text-white/50">
                {c.gaugeAfter}/{c.needAfter}
              </span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
