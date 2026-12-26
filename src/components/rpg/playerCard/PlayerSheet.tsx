import { Lock } from "lucide-react";
import { PlayerRadar } from "@/components/rpg/playerCard/PlayerRadar";
import { Skeleton } from "@/components/ui/skeleton";
import { APP_THEME as theme, ringOutset } from "@/components/rpg/appTheme";
import { useAuth } from "@/hooks/use-auth";
import { usePlayerCard } from "@/hooks/usePlayerCard";
import { useProfile } from "@/hooks/useProfile";
import {
  PLAYER_GROUPS,
  PLAYER_GROUP_NAMES,
  type PlayerCardModel,
} from "@/lib/fitness/rpg/playerCard";

/**
 * LA FICHE — façon fiche de joueur d'un jeu de manager (choix de Nathan, 15/12/2026).
 * Attributs sur 20 (corps et entraînement), radar contre toi-même il y a 30 jours,
 * courbe de la note depuis le départ de la carte, et rapport de l'entraîneur. Tout vient de `lib/fitness/rpg/playerCard.ts`.
 */
export function PlayerSheet() {
  const { user } = useAuth();
  const { pseudo, avatarUrl } = useProfile(user?.email?.split("@")[0] ?? "Toi");
  const { card } = usePlayerCard();

  if (!card) return <Skeleton className="h-[520px] w-full rounded-2xl" />;

  const stars = Math.round((card.overall / 20) * 2) / 2;
  const strongest = card.strongest ? PLAYER_GROUP_NAMES[card.strongest].toLowerCase() : null;
  const weakest = card.weakest ? PLAYER_GROUP_NAMES[card.weakest].toLowerCase() : null;

  return (
    <section aria-label="Ta fiche" className="flex flex-col gap-4">
      <div className="grid grid-cols-[58px_1fr_auto] items-center gap-3">
        <div
          className="h-[58px] w-[58px] overflow-hidden rounded-full bg-white/5"
          style={{ boxShadow: ringOutset(theme.primary, "ff", 2) }}
        >
          {avatarUrl && (
            <img
              src={avatarUrl}
              alt=""
              className="h-full w-full scale-[1.35] object-cover object-[50%_20%]"
            />
          )}
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-[24px] font-extrabold leading-tight tracking-tight">
            {pseudo}
          </h2>
          <p className="text-[12px] leading-snug text-muted-foreground">
            <b className="font-semibold text-foreground/90">
              {card.sessionsCount} séance{card.sessionsCount > 1 ? "s" : ""}
            </b>{" "}
            {card.startDate ? `depuis le ${fr(card.startDate)}` : "pour l'instant"}
            {strongest && weakest && strongest !== weakest && (
              <>
                <br />
                Point fort&#8239;: {strongest}. Point faible&#8239;: {weakest}.
              </>
            )}
          </p>
        </div>
        <div className="text-center">
          <div
            className="grid h-[52px] w-[62px] place-items-center rounded-xl text-[31px] font-extrabold tracking-tight"
            style={{
              color: theme.text,
              background: `linear-gradient(160deg, color-mix(in oklch, ${theme.primary} 32%, transparent), transparent)`,
              boxShadow: ringOutset(theme.secondary, "b3", 1.5),
            }}
          >
            {card.overall}
          </div>
          <Stars value={stars} color={theme.secondary} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-5">
        <div>
          <h3 className="mb-1 text-[11.5px] font-bold" style={{ color: theme.secondary }}>
            Corps
          </h3>
          {PLAYER_GROUPS.slice()
            .sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))
            .map((g) => {
              const s = card.stats[g];
              const v = to20(s.value);
              const up = v > to20(s.value30);
              return (
                <AttrRow
                  key={g}
                  label={PLAYER_GROUP_NAMES[g]}
                  value={v}
                  arrow={up ? "up" : null}
                  locked={s.locked}
                />
              );
            })}
        </div>
        <div>
          <h3 className="mb-1 text-[11.5px] font-bold" style={{ color: theme.secondary }}>
            Entraînement
          </h3>
          {card.attributes.map((a) => (
            <AttrRow key={a.key} label={a.label} value={a.value} title={a.detail} />
          ))}
          <p className="mt-2 text-[10.5px] leading-snug text-muted-foreground">
            {card.attributes.find((a) => a.key === "progression")?.detail}.
          </p>
        </div>
      </div>

      <div className="flex justify-center">
        <PlayerRadar
          stats={card.stats}
          stroke={theme.secondary}
          fill={`color-mix(in oklch, ${theme.secondary} 22%, transparent)`}
          size={240}
        />
      </div>

      <OverallChart card={card} stroke={theme.secondary} />

      {card.report.length > 0 && (
        <div>
          <h3 className="mb-1 text-[13px] font-bold">Rapport de l'entraîneur</h3>
          {card.report.map((r, i) => (
            <div
              key={i}
              className="grid grid-cols-[20px_1fr] gap-2 border-t border-white/[0.06] py-2 text-[12.5px] leading-snug text-foreground/80"
            >
              <span
                className={`mt-px grid h-5 w-5 place-items-center rounded-full text-[11px] font-extrabold ${
                  r.tone === "ok"
                    ? "bg-emerald-400/15 text-emerald-400"
                    : "bg-rose-400/15 text-rose-400"
                }`}
                aria-hidden
              >
                {r.tone === "ok" ? "✓" : "!"}
              </span>
              <span>
                <b className="font-bold text-white">{r.title}</b> {r.detail}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const ORDER = ["pec", "dos", "epaules", "bras", "jambes", "abdos"];
const to20 = (v: number) => Math.max(1, Math.min(20, Math.round(v / 5)));

function fr(ymd: string) {
  const [, m, d] = ymd.split("-");
  return `${d}/${m}`;
}

function Stars({ value, color }: { value: number; color: string }) {
  return (
    <div className="mt-1 text-[11px] tracking-[1px]" aria-label={`${value} étoiles sur 5`}>
      {Array.from({ length: 5 }, (_, i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        return (
          <span key={i} className="relative inline-block text-white/20">
            ★
            {fill > 0 && (
              <span
                className="absolute inset-0 overflow-hidden"
                style={{ width: `${fill * 100}%`, color }}
              >
                ★
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

function AttrRow({
  label,
  value,
  arrow = null,
  locked = false,
  title,
}: {
  label: string;
  value: number;
  arrow?: "up" | "down" | null;
  locked?: boolean;
  title?: string;
}) {
  const tone =
    value <= 5
      ? "bg-rose-400/20 text-rose-300"
      : value <= 10
        ? "bg-amber-400/20 text-amber-300"
        : value <= 15
          ? "bg-white/10 text-zinc-100"
          : "bg-emerald-400/20 text-emerald-300";
  return (
    <div
      className="grid h-[27px] grid-cols-[1fr_14px_26px] items-center border-b border-white/5 text-[13.5px] font-medium text-foreground/90"
      title={title}
    >
      <span className="flex items-center gap-1 truncate">
        {label}
        {locked && <Lock className="h-2.5 w-2.5 text-amber-300/80" aria-label="au palier" />}
      </span>
      <span
        className={`text-center text-[9px] ${arrow === "up" ? "text-emerald-400" : "text-rose-400"}`}
      >
        {arrow === "up" ? "▲" : arrow === "down" ? "▼" : ""}
      </span>
      <span
        className={`grid h-5 place-items-center rounded-[5px] text-[13.5px] font-extrabold tabular-nums ${tone}`}
      >
        {value}
      </span>
    </div>
  );
}

const MONTHS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

function OverallChart({ card, stroke }: { card: PlayerCardModel; stroke: string }) {
  const pts = card.history;
  if (pts.length < 2) return null;
  const W = 370;
  const H = 150;
  const L = 26;
  const R = 10;
  const T = 10;
  const B = 22;
  const t = (d: string) => new Date(`${d}T12:00:00`).getTime();
  const t0 = t(pts[0].date);
  const t1 = t(pts[pts.length - 1].date);
  const vals = pts.map((p) => p.overall);
  const ymin = Math.floor(Math.min(40, ...vals) / 10) * 10;
  const ymax = Math.max(ymin + 20, Math.ceil((Math.max(...vals) + 2) / 10) * 10);
  const X = (d: string) => L + ((W - L - R) * (t(d) - t0)) / Math.max(1, t1 - t0);
  const Y = (v: number) => T + (H - T - B) * (1 - (v - ymin) / (ymax - ymin));
  const line = pts
    .map((p, i) => `${i ? "L" : "M"}${X(p.date).toFixed(1)},${Y(p.overall).toFixed(1)}`)
    .join(" ");
  const grid = [];
  for (let v = ymin; v <= ymax; v += 10) grid.push(v);
  const months: Array<{ x: number; label: string }> = [];
  const start = new Date(`${pts[0].date}T12:00:00`);
  for (
    let m = new Date(start.getFullYear(), start.getMonth(), 15);
    m.getTime() <= t1;
    m.setMonth(m.getMonth() + 1)
  ) {
    if (m.getTime() >= t0)
      months.push({ x: X(m.toISOString().slice(0, 10)), label: MONTHS[m.getMonth()] });
  }
  const last = pts[pts.length - 1];
  const pl = card.plateau;

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-bold">Note globale depuis le {fr(pts[0].date)}</span>
        <span className="text-[12px] text-muted-foreground">40 au départ</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-1 w-full"
        role="img"
        aria-label={`Note globale : de 40 à ${card.overall}`}
      >
        <defs>
          <linearGradient id="player-sheet-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={stroke} stopOpacity={0.28} />
            <stop offset="1" stopColor={stroke} stopOpacity={0} />
          </linearGradient>
        </defs>
        {grid.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="rgba(255,255,255,.07)" />
            <text
              x={L - 6}
              y={Y(v) + 3.5}
              textAnchor="end"
              fontSize={9.5}
              fill="rgba(214,208,230,.55)"
            >
              {v}
            </text>
          </g>
        ))}
        {pl && (
          <g>
            <rect
              x={X(pl.from)}
              y={T}
              width={X(pl.to) - X(pl.from)}
              height={H - T - B}
              fill="rgba(251,113,133,.07)"
            />
            <text
              x={(X(pl.from) + X(pl.to)) / 2}
              y={Y(ymin + (ymax - ymin) * 0.45)}
              textAnchor="middle"
              fontSize={10.5}
              fontWeight={700}
              fill="rgba(253,164,175,.85)"
            >
              Plateau
            </text>
            <text
              x={(X(pl.from) + X(pl.to)) / 2}
              y={Y(ymin + (ymax - ymin) * 0.45) + 13}
              textAnchor="middle"
              fontSize={9.5}
              fill="rgba(253,164,175,.65)"
            >
              +{pl.gain.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} en{" "}
              {Math.round((t(pl.to) - t(pl.from)) / 6048e5)} semaines
            </text>
          </g>
        )}
        <path
          d={`${line} L${X(last.date)},${Y(ymin)} L${X(pts[0].date)},${Y(ymin)} Z`}
          fill="url(#player-sheet-area)"
        />
        <path d={line} fill="none" stroke={stroke} strokeWidth={2.2} strokeLinejoin="round" />
        <circle
          cx={X(last.date)}
          cy={Y(last.overall)}
          r={4}
          fill={stroke}
          stroke="#0d0c15"
          strokeWidth={2}
        />
        {months.map((m, i) => (
          <text
            key={i}
            x={m.x}
            y={H - 6}
            textAnchor="middle"
            fontSize={9.5}
            fill="rgba(214,208,230,.55)"
          >
            {m.label}
          </text>
        ))}
      </svg>
    </div>
  );
}
