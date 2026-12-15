import { motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { Lock } from "lucide-react";

import { RankIllustration } from "@/components/rpg/RankIllustration";
import { PlayerRadar } from "@/components/rpg/playerCard/PlayerRadar";
import { EASE_OUT } from "@/components/rpg/premium/tokens";
import {
  rankFlagGlow,
  rankGlowShadow,
  rankMetallicGradient,
  rankRingOutset,
  rankTextGlow,
  rankThemeByKey,
} from "@/components/rpg/rankTheme";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { usePlayerCard } from "@/hooks/usePlayerCard";
import { useProfile } from "@/hooks/useProfile";
import { useUserStats } from "@/hooks/useUserStats";
import {
  PLAYER_GROUP_CODES,
  formatKgRepsFr,
  formatPoints,
  type NextUp,
  type PlayerGroup,
  type PlayerStat,
} from "@/lib/fitness/rpg/playerCard";
import { titleProgressForXp } from "@/lib/fitness/rpg/titleProgress";

/** Silhouette de la carte (300 × 420) : coins hauts chanfreinés, pointe de blason en bas. */
const CARD_PATH =
  "M 22,0 H 278 L 300,22 V 372 Q 300,384 290,390 L 156,418 Q 150,420 144,418 L 10,390 Q 0,384 0,372 V 22 Z";
const LEFT: PlayerGroup[] = ["pec", "dos", "epaules"];
const RIGHT: PlayerGroup[] = ["bras", "jambes", "abdos"];

/**
 * TA CARTE — la carte joueur de l'Accueil (choix de Nathan, 15/12/2026, variante « Ultimate »).
 *
 * Ta photo, ta note globale, tes 6 stats avec leur jauge, le radar contre toi-même il y a 30 jours,
 * et la marque exacte à battre pour chaque +1. Toute la règle (farm, paliers, points) vit dans
 * `lib/fitness/rpg/playerCard.ts`. Le rang reste le blason de la carte, via `RankIllustration`, et
 * teinte toute la matière via `rankTheme.ts`.
 *
 * Toucher la carte ouvre la fiche complète (page Progression).
 */
export function ProfileHeroCard() {
  const { user } = useAuth();
  const { pseudo, avatarUrl } = useProfile(user?.email?.split("@")[0] ?? "Toi");
  const { data: userStats } = useUserStats();
  const { isLoading, card } = usePlayerCard();

  if (!card || !userStats) {
    return (
      <section aria-busy={isLoading} className="mb-4">
        <Skeleton className="mx-auto h-[420px] w-[300px] rounded-[24px]" />
      </section>
    );
  }

  const rankKey = titleProgressForXp(userStats.xp).title.key;
  const rankLabel = titleProgressForXp(userStats.xp).title.label;
  const theme = rankThemeByKey(rankKey);
  const gain = card.overall - card.overall30;
  const empty = card.startDate === null;

  return (
    <section aria-label="Ta carte" className="mb-5">
      <div className="mb-2 flex items-baseline justify-between px-1">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Ta carte
        </h2>
        {gain > 0 && (
          <span className="text-[12px] font-semibold text-emerald-400">▲ {gain} en 30 jours</span>
        )}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        whileTap={{ scale: 0.985 }}
        transition={{ duration: 0.5, ease: EASE_OUT }}
        className="relative mx-auto h-[420px] w-[300px]"
      >
        <Link
          to="/progression"
          className="absolute inset-0 z-20"
          aria-label={`Ta carte : note ${card.overall}, ouvrir ta fiche`}
        />
        <div
          aria-hidden
          className="absolute inset-x-[10px] bottom-[-6px] top-[30px] rounded-[40px] blur-[22px]"
          style={{
            background: `radial-gradient(closest-side, ${theme.glow}, transparent)`,
            opacity: 0.5,
          }}
        />
        <div
          className="absolute inset-0 overflow-hidden"
          style={{
            clipPath: `path("${CARD_PATH}")`,
            background:
              `radial-gradient(55% 42% at 66% 26%, color-mix(in oklch, ${theme.secondary} 30%, transparent), transparent 72%),` +
              `repeating-linear-gradient(118deg, color-mix(in oklch, ${theme.secondary} 5%, transparent) 0 1px, transparent 1px 8px),` +
              `linear-gradient(168deg, color-mix(in oklch, ${theme.primary} 28%, oklch(0.16 0.01 70)) 0%, oklch(0.13 0.01 70) 42%, oklch(0.09 0.005 70) 100%)`,
          }}
        >
          {/* Portrait : ta photo de profil ; à défaut, l'illustration de ton rang. */}
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt=""
              className="absolute left-[66px] top-[4px] h-[244px] w-[244px] object-cover"
              style={{
                objectPosition: "50% 35%",
                WebkitMaskImage: "radial-gradient(closest-side, #000 66%, transparent 100%)",
                maskImage: "radial-gradient(closest-side, #000 66%, transparent 100%)",
              }}
            />
          ) : (
            <div className="absolute left-[110px] top-[24px] h-[200px] w-[160px] opacity-90">
              <RankIllustration rankKey={rankKey} label={rankLabel} className="h-full w-full" />
            </div>
          )}

          <div
            className="font-card absolute left-[22px] top-[18px] text-[70px] font-black leading-[0.8] tracking-tight"
            style={{
              backgroundImage: rankMetallicGradient(theme),
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              color: "transparent",
              filter: rankFlagGlow(theme.glow, 6),
            }}
          >
            {card.overall}
          </div>
          <div
            className="absolute left-[27px] top-[84px] h-[52.5px] w-[42px] overflow-hidden rounded-md bg-black"
            style={{
              boxShadow: `${rankRingOutset(theme.secondary, "bf")}, ${rankGlowShadow(theme.glow, 4, 14, 0)}`,
            }}
          >
            <RankIllustration rankKey={rankKey} label={rankLabel} className="h-full w-full" />
          </div>

          <div className="absolute inset-x-0 top-[226px] flex items-center gap-3 px-[26px]">
            <i
              className="h-px flex-1"
              style={{ background: `linear-gradient(90deg, transparent, ${theme.secondary})` }}
            />
            <span
              className="font-card whitespace-nowrap text-[31px] font-extrabold uppercase tracking-[0.12em]"
              style={{ color: theme.text, textShadow: rankTextGlow(theme.glow, 18) }}
            >
              {pseudo.length > 12 ? `${pseudo.slice(0, 11)}…` : pseudo}
            </span>
            <i
              className="h-px flex-1"
              style={{ background: `linear-gradient(270deg, transparent, ${theme.secondary})` }}
            />
          </div>

          <div className="absolute inset-x-[28px] top-[270px] grid grid-cols-[1fr_1px_1fr] gap-x-4">
            <div className="flex flex-col">
              {LEFT.map((g) => (
                <StatCell key={g} stat={card.stats[g]} accent={theme.secondary} />
              ))}
            </div>
            <span
              aria-hidden
              style={{
                background: `linear-gradient(180deg, transparent, ${theme.secondary}, transparent)`,
                opacity: 0.6,
              }}
            />
            <div className="flex flex-col">
              {RIGHT.map((g) => (
                <StatCell key={g} stat={card.stats[g]} accent={theme.secondary} />
              ))}
            </div>
          </div>
        </div>

        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0"
          viewBox="0 0 300 420"
          width={300}
          height={420}
        >
          <defs>
            <linearGradient id="player-card-frame" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={theme.text} />
              <stop offset=".45" stopColor={theme.primary} />
              <stop offset=".7" stopColor={theme.secondary} />
              <stop offset="1" stopColor={theme.primary} />
            </linearGradient>
          </defs>
          <path
            d="M 22,1 H 278 L 299,22 V 372 Q 299,383.5 289.5,389.5 L 156,417 Q 150,419 144,417 L 10.5,389.5 Q 1,383.5 1,372 V 22 Z"
            fill="none"
            stroke="url(#player-card-frame)"
            strokeWidth={2.2}
          />
          <path
            d="M 27,8 H 273 L 292,27 V 369 Q 292,378.5 284,383.5 L 155,410.5 Q 150,412 145,410.5 L 16,383.5 Q 8,378.5 8,369 V 27 Z"
            fill="none"
            stroke={theme.secondary}
            strokeOpacity={0.38}
          />
          <path d="M 150,404 l 5,5 l -5,5 l -5,-5 Z" fill={theme.secondary} opacity={0.85} />
        </svg>
      </motion.div>

      {empty ? (
        <p className="mt-4 px-2 text-center text-[12px] leading-snug text-white/60">
          Ta carte démarre à 40 partout. Chaque série que tu valides remplit la jauge de son groupe.
        </p>
      ) : (
        <>
          <div className="mt-3 flex items-start gap-1">
            <div className="shrink-0">
              <PlayerRadar
                stats={card.stats}
                stroke={theme.secondary}
                fill={`color-mix(in oklch, ${theme.secondary} 22%, transparent)`}
              />
            </div>
            <div className="min-w-0 flex-1 pt-2.5">
              <h3 className="mb-1.5 text-[13px] font-bold text-foreground">Prochain +1</h3>
              <ul>
                {card.nextUps.map((n) => (
                  <NextUpRow key={n.group} next={n} accent={theme.secondary} />
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-1 px-1 text-[11px] leading-snug text-muted-foreground">
            <b className="font-semibold text-foreground/85">Chaque série remplit sa jauge.</b> Tous
            les 10 points, un palier&#8239;: il cède dès que tu bats une marque, 1 rep ou 1 cran de
            plus.
          </p>
        </>
      )}
    </section>
  );
}

function StatCell({ stat, accent }: { stat: PlayerStat; accent: string }) {
  const pct = Math.round((Math.min(stat.gauge, stat.need) / stat.need) * 100);
  return (
    <div
      className="flex h-[33px] flex-col justify-center overflow-hidden"
      aria-label={`${PLAYER_GROUP_CODES[stat.group]} ${stat.value}${stat.locked ? ", palier à percer" : ""}`}
    >
      <div className="flex h-[20px] items-baseline gap-1.5">
        <b className="font-card w-[30px] text-[27px] font-extrabold leading-none text-white">
          {stat.value}
        </b>
        <em
          className="font-card text-[16px] font-bold not-italic leading-none tracking-[0.06em]"
          style={{ color: accent }}
        >
          {PLAYER_GROUP_CODES[stat.group]}
        </em>
      </div>
      <div className="mt-[3px] flex h-[10px] items-center gap-1.5">
        <span className="h-[2.5px] flex-1 overflow-hidden rounded-full bg-white/10">
          <span
            className="block h-full rounded-full"
            style={{
              width: `${pct}%`,
              background: stat.locked
                ? `linear-gradient(90deg, transparent, ${accent})`
                : "linear-gradient(90deg,#047857,#34d399)",
            }}
          />
        </span>
        {stat.locked ? (
          <Lock className="h-2.5 w-2.5" style={{ color: accent }} aria-hidden />
        ) : (
          <span className="font-card text-[9px] font-bold tracking-wide text-emerald-400">
            {stat.gauge}/{stat.need}
          </span>
        )}
      </div>
    </div>
  );
}

function NextUpRow({ next, accent }: { next: NextUp; accent: string }) {
  const code = PLAYER_GROUP_CODES[next.group];
  if (next.kind === "farm") {
    return (
      <li className="grid h-[31px] grid-cols-[38px_1fr] items-center">
        <span className="font-card text-[14px] font-bold tracking-wide text-emerald-400">
          {code}
        </span>
        <span className="leading-tight">
          <span className="block text-[10.5px] text-muted-foreground">Jauge libre</span>
          <span className="block text-[12.5px] font-bold text-white">
            {next.setsLeft} série{(next.setsLeft ?? 0) > 1 ? "s" : ""}
          </span>
        </span>
      </li>
    );
  }
  if (next.kind === "unmeasured") {
    return (
      <li className="grid h-[31px] grid-cols-[38px_1fr] items-center">
        <span
          className="font-card flex items-center gap-0.5 text-[14px] font-bold tracking-wide"
          style={{ color: accent }}
        >
          <Lock className="h-2.5 w-2.5" aria-hidden />
          {code}
        </span>
        <span className="text-[10.5px] leading-tight text-muted-foreground">
          Aucune marque mesurée&#8239;: ajoute un exercice chargé
        </span>
      </li>
    );
  }
  return (
    <li className="grid h-[31px] grid-cols-[38px_1fr] items-center">
      <span
        className="font-card flex items-center gap-0.5 text-[14px] font-bold tracking-wide"
        style={{ color: accent }}
      >
        <Lock className="h-2.5 w-2.5" aria-hidden />
        {code}
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-[10.5px] text-muted-foreground">
          {next.exerciseName}
        </span>
        <span className="block text-[12.5px] font-bold text-white">
          {formatPoints(next.target!.points)} pts{" "}
          <span className="text-[10.5px] font-medium text-muted-foreground">
            {formatKgRepsFr(next.target!)}
          </span>
        </span>
      </span>
    </li>
  );
}
