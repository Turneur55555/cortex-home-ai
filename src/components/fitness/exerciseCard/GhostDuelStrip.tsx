import { formatKgRepsFr, formatPoints, liveDuel } from "@/lib/fitness/rpg/playerCard";
import type { Effort } from "@/lib/fitness/timedSets";

function fr(ymd: string) {
  const [, m, d] = ymd.split("-");
  return `${d}/${m}`;
}

const STATE = {
  win: { label: "Round gagné", cls: "text-emerald-300" },
  draw: { label: "Égalité", cls: "text-amber-200" },
  loss: { label: "Derrière", cls: "text-rose-300" },
} as const;

/**
 * LE FANTÔME PENDANT LA SÉANCE (15/12/2026) — sur chaque exercice, ton meilleur score de la
 * dernière fois, ce que tu fais aujourd'hui, et la marque à battre (en points d'abord, la charge
 * en petit pour savoir quoi mettre sur la machine). Le round se joue ici, pas à la fin.
 */
export function GhostDuelStrip({
  current,
  ghostSets,
  ghostDate,
}: {
  current: ReadonlyArray<Effort & { weight: number | null; completed: boolean | null }>;
  ghostSets: ReadonlyArray<Effort & { weight: number | null }>;
  ghostDate: string;
}) {
  const duel = liveDuel(current, ghostSets);
  if (!duel) return null;
  const state = duel.result ? STATE[duel.result] : null;
  return (
    <div
      className="mt-2 flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-[11px]"
      style={{ background: "linear-gradient(90deg, rgba(91,132,255,.12), rgba(239,75,79,.10))" }}
      aria-label={`Fantôme du ${fr(ghostDate)} : ${duel.ghost.points} points. À battre : ${duel.target.points} points.`}
    >
      <span className="leading-tight">
        <span className="block text-[9.5px] text-white/45">Fantôme du {fr(ghostDate)}</span>
        <span className="font-card text-[15px] font-bold text-[#cbd7ff]">
          {formatPoints(duel.ghost.points)} pts
        </span>
      </span>
      <span className="text-center leading-tight">
        {state ? (
          <>
            <span className="block text-[9.5px] text-white/45">Toi</span>
            <span className="font-card text-[15px] font-bold text-[#ffd2d3]">
              {formatPoints(duel.me!.points)} pts
            </span>
            <span className={`ml-1.5 text-[10px] font-bold ${state.cls}`}>{state.label}</span>
          </>
        ) : (
          <span className="text-[10px] text-white/45">Valide une série</span>
        )}
      </span>
      <span className="text-right leading-tight">
        <span className="block text-[9.5px] text-white/45">À battre</span>
        <span className="font-card text-[15px] font-bold text-white">
          {formatPoints(duel.target.points)} pts
        </span>
        <span className="block text-[9.5px] text-white/50">{formatKgRepsFr(duel.target)}</span>
      </span>
    </div>
  );
}
