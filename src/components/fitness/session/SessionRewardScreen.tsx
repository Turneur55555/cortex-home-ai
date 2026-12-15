import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, CloudOff, Loader2, Trophy } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getRewardTrophy } from "@/assets/rewards";
import { AnimatedNumber } from "@/components/fitness/AnimatedNumber";
import { MasteryBar } from "@/components/fitness/MasteryBar";
import { Confetti } from "@/components/fitness/session/WorkoutCelebration";
import {
  RANK_AMBIANCE,
  rankGlowShadow,
  rankTextGlow,
  rankThemeByKey,
} from "@/components/rpg/rankTheme";
import { useSessionReward } from "@/hooks/useSessionReward";
import { useAuth } from "@/hooks/use-auth";
import { useSessionFight } from "@/hooks/usePlayerCard";
import { useProfile } from "@/hooks/useProfile";
import { GhostFightPanel } from "@/components/fitness/session/GhostFightPanel";
import { Portal } from "@/components/Portal";
import { buildTitleTransition } from "@/lib/fitness/rpg/sessionReward";
import { nextGradeLabel } from "@/lib/fitness/rpg/titleProgress";

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Séquence de la célébration de montée de grade — purement présentationnelle
 * (aucun impact sur `titleTransition`, déjà calculé par la logique métier).
 * "next" est l'état stable final (et le seul état pour un gain d'XP sans
 * changement de grade) : jamais de barre de progression pendant les autres
 * phases, elle ne réapparaît qu'à la prochaine séance (nouvel écran).
 */
type CelebrationPhase =
  | "counting"
  | "charge"
  | "unlocked"
  | "transition"
  | "rankUnlocked"
  | "firstGrade"
  | "next";

const PHASE_DURATIONS: Partial<Record<CelebrationPhase, number>> = {
  counting: 950,
  charge: 650,
  unlocked: 900,
  transition: 1100,
  rankUnlocked: 900,
  firstGrade: 1100,
};

function Section({ delay, children }: { delay: number; children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.5, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Écran de récompense de fin de séance — UN SEUL écran premium, épuré comme
 * une récompense de RPG : l'illustration du rang, l'XP gagnée, la
 * progression vers le prochain grade. Le détail des sources d'XP reste
 * calculé (voir `useSessionReward`) mais n'est plus affiché ici — il
 * rejoindra une page d'historique dédiée.
 *
 * Lecture seule : toutes les valeurs viennent du serveur (xp_events /
 * workouts.xp_* via useSessionReward). CHANTIER 4 (CRIT-03) : tant que le
 * serveur n'a pas versé l'XP de cette séance (clôture encore en file de
 * synchronisation, ou hors connexion), l'écran affiche un ÉTAT HONNÊTE —
 * « en attente de synchronisation » / « calcul en cours » — au lieu du
 * « +0 XP » et de la barre figée d'avant. Aucun montant, aucune montée de
 * grade et aucun record ne sont montrés avant confirmation serveur ; l'écran
 * bascule tout seul dès que la récompense arrive, sans action utilisateur. Toutes les couleurs dynamiques
 * (halo, +XP, barre de progression, célébration de montée de grade)
 * suivent le `RankTheme` du rang courant — aucune palette propre à cet écran.
 *
 * Montée de grade (`titleTransition.gradeUp`) : remplace la barre de
 * progression par une petite cinématique en phases (compteur → charge →
 * révélation → objectif suivant), sans jamais montrer barre pleine puis
 * barre revenue à zéro. Un changement de Rang (pas seulement de Grade) va
 * plus loin : l'illustration change aussi, avec une étape « Nouveau rang »
 * dédiée avant le premier grade du nouveau rang.
 */
export function SessionRewardScreen({
  workoutId,
  onContinue,
}: {
  workoutId: string;
  title: string;
  onContinue: () => void;
  /** Bilan IA détaillé — facultatif : la séance enregistrée après coup depuis l'Accueil n'en a pas. */
  onViewAnalysis?: () => void;
}) {
  const { totalXp, breakdown, level, hasXp, confirmation } = useSessionReward(workoutId);
  // CHANTIER 4 (CRIT-03) : tant que le serveur n'a pas versé l'XP de CETTE
  // séance, aucun montant ni aucune progression n'est affiché — un état
  // honnête prend la place (voir `lib/fitness/rpg/rewardConfirmation.ts`).
  // `level` est alors une transition neutre : `gradeUp` est donc déjà faux,
  // la cinématique de montée de grade ne peut pas se déclencher par erreur.
  const rewardPending = confirmation !== "confirmed";
  const titleTransition = buildTitleTransition(level.xpBefore, level.xpAfter);
  const hasPr = breakdown.some((b) => b.source === "pr_muscu");
  const rankKey = titleTransition.after.title.key;
  const beforeRankKey = titleTransition.before.title.key;
  const theme = rankThemeByKey(rankKey);
  const ambiance = RANK_AMBIANCE[rankKey];

  const gradeUp = titleTransition.gradeUp;
  const rankChanged = gradeUp && beforeRankKey !== rankKey;

  // Combat contre le fantôme (15/12/2026) : il prend la place du trophée et du gros « +XP ».
  // Une montée de grade garde sa cinématique complète (rare, et c'est elle la nouvelle).
  const { user } = useAuth();
  const { fight, changes } = useSessionFight(workoutId);
  const { pseudo, avatarUrl } = useProfile(user?.email?.split("@")[0] ?? "Toi");
  const showFight = !!fight && !gradeUp;

  const steps = useMemo<CelebrationPhase[]>(() => {
    if (!gradeUp) return ["next"];
    return rankChanged
      ? ["counting", "charge", "rankUnlocked", "firstGrade", "next"]
      : ["counting", "charge", "unlocked", "transition", "next"];
  }, [gradeUp, rankChanged]);

  const [stepIndex, setStepIndex] = useState(0);
  const phase = steps[Math.min(stepIndex, steps.length - 1)];

  useEffect(() => {
    if (stepIndex >= steps.length - 1) return;
    const duration = PHASE_DURATIONS[steps[stepIndex]] ?? 800;
    const timer = setTimeout(() => setStepIndex((i) => i + 1), duration);
    return () => clearTimeout(timer);
  }, [stepIndex, steps]);

  const celebrating = gradeUp && phase !== "counting";
  const settled = !gradeUp || phase === "next";
  const displayedRankKey =
    rankChanged && (phase === "counting" || phase === "charge") ? beforeRankKey : rankKey;
  const trophySrc = getRewardTrophy(displayedRankKey);

  return (
    <Portal>
      <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/80 px-4 py-8 backdrop-blur-sm">
        <Confetti />

        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: EASE }}
          className="relative w-full max-w-sm overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-b from-[#161311] to-[#0b0a09] px-6 pb-6 pt-3"
          style={{ boxShadow: rankGlowShadow(theme.glow, -20, 80, -24) }}
        >
          {/* Halo d'ambiance */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-48"
            style={{
              background: `radial-gradient(120% 100% at 50% 0%, ${theme.glow} 0%, transparent 70%)`,
            }}
          />

          {/* Fond assombri pendant la célébration de montée de grade */}
          {gradeUp && (
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-[28px] bg-black"
              initial={{ opacity: 0 }}
              animate={{ opacity: celebrating ? 0.32 : 0 }}
              transition={{ duration: 0.5, ease: EASE }}
            />
          )}

          {/* Hero — le combat contre ton fantôme, sinon l'illustration du rang */}
          {showFight ? (
            <Section delay={0.05}>
              <div className="relative pt-3">
                <GhostFightPanel
                  fight={fight}
                  changes={changes}
                  pseudo={pseudo}
                  avatarUrl={avatarUrl}
                />
              </div>
            </Section>
          ) : (
            <Section delay={0.05}>
              <div className="relative text-center">
                {trophySrc ? (
                  <div className="relative mx-auto flex h-[300px] w-[300px] items-center justify-center">
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-4 rounded-full blur-2xl"
                      style={{
                        background: `radial-gradient(circle, ${theme.glow} 0%, transparent 72%)`,
                      }}
                    />
                    {/* Effets du RankTheme (halo qui respire + éclat diagonal,
                    cadencés par RANK_AMBIANCE) pendant la célébration. */}
                    {celebrating && (
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
                        style={
                          {
                            "--rank-halo-duration": `${ambiance.haloDuration}s`,
                            "--rank-sweep-duration": `${ambiance.sweepDuration}s`,
                            "--primary-glow-soft": theme.glow,
                          } as React.CSSProperties
                        }
                      >
                        <div
                          className="absolute inset-0 animate-rank-breathe"
                          style={{
                            background: `radial-gradient(60% 60% at 50% 50%, ${theme.glow} 0%, transparent 75%)`,
                          }}
                        />
                        <div className="absolute inset-0 rank-glint-layer" />
                      </div>
                    )}
                    <AnimatePresence mode="wait">
                      <motion.img
                        key={displayedRankKey}
                        src={trophySrc}
                        alt={`Récompense — ${titleTransition.after.title.label}`}
                        loading="eager"
                        decoding="async"
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{
                          opacity: 1,
                          scale: celebrating && !settled ? [1, 1.05, 1] : 1,
                        }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        transition={
                          celebrating && !settled
                            ? {
                                scale: {
                                  duration: ambiance.haloDuration / 2,
                                  repeat: Infinity,
                                  ease: "easeInOut",
                                },
                                opacity: { duration: 0.4 },
                              }
                            : { duration: 0.4, ease: EASE }
                        }
                        className="relative h-full w-full object-contain"
                        style={{
                          filter: `drop-shadow(0 16px 28px ${theme.glow})`,
                          WebkitMaskImage:
                            "radial-gradient(closest-side, black 82%, transparent 100%)",
                          maskImage: "radial-gradient(closest-side, black 82%, transparent 100%)",
                        }}
                      />
                    </AnimatePresence>
                  </div>
                ) : (
                  <div className="text-5xl">🏆</div>
                )}
                <h2 className="mt-1 text-lg font-bold tracking-tight text-white">
                  Séance terminée !
                </h2>
              </div>
            </Section>
          )}

          {/* XP totale gagnée */}
          {hasXp && !rewardPending && showFight && (
            <Section delay={0.5}>
              <p className="mt-4 text-center text-[12px] text-white/55">
                <b className="font-bold" style={{ color: theme.secondary }}>
                  +{totalXp} XP
                </b>
                {titleTransition.after.isMax
                  ? " · Grade suprême atteint"
                  : ` · encore ${titleTransition.after.xpToNext.toLocaleString("fr-FR")} XP avant ${nextGradeLabel(titleTransition.after)}`}
              </p>
            </Section>
          )}

          {hasXp && !rewardPending && !showFight && (
            <Section delay={0.15}>
              <div className="mt-4 text-center">
                <div
                  className="text-[44px] font-black leading-none tracking-tight"
                  style={{ color: theme.secondary, textShadow: rankTextGlow(theme.glow, 26) }}
                >
                  +<AnimatedNumber value={totalXp} /> XP
                </div>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">
                  Expérience gagnée
                </p>
              </div>
            </Section>
          )}

          {/* Progression vers le prochain grade — OU célébration de montée de
            grade (jamais les deux : la barre disparaît complètement tant que
            la célébration joue). */}
          {rewardPending ? (
            <Section delay={0.28}>
              <div className="mt-5 rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-center">
                {confirmation === "syncing" ? (
                  <>
                    <CloudOff aria-hidden className="mx-auto h-5 w-5 text-white/40" />
                    <p className="mt-2 text-sm font-bold text-white/85">
                      Récompense en attente de synchronisation
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-white/45">
                      Ta séance est enregistrée sur l'appareil. L'XP est calculée par le serveur :
                      elle s'affichera dès le retour du réseau.
                    </p>
                  </>
                ) : (
                  <>
                    <Loader2 aria-hidden className="mx-auto h-5 w-5 animate-spin text-white/40" />
                    <p className="mt-2 text-sm font-bold text-white/85">Calcul de ta récompense…</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-white/45">
                      Ta séance vient d'être envoyée. L'XP s'affichera dès que le serveur l'aura
                      versée.
                    </p>
                  </>
                )}
              </div>
            </Section>
          ) : gradeUp ? (
            <Section delay={0.32}>
              <div className="mt-5 min-h-[132px] rounded-2xl border border-white/8 bg-white/[0.03] p-5 text-center">
                <AnimatePresence mode="wait">
                  {(phase === "unlocked" || phase === "rankUnlocked") && (
                    <motion.div
                      key="unlocked"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.45, ease: EASE }}
                    >
                      <p
                        className="text-2xl font-black uppercase tracking-[0.08em]"
                        style={{ color: theme.secondary, textShadow: rankTextGlow(theme.glow, 22) }}
                      >
                        {phase === "rankUnlocked" ? "Nouveau rang" : "Grade débloqué"}
                      </p>
                      {phase === "rankUnlocked" && (
                        <p className="mt-1 text-3xl font-black uppercase tracking-wide text-white">
                          {titleTransition.after.title.label}
                        </p>
                      )}
                    </motion.div>
                  )}

                  {phase === "transition" && (
                    <motion.div
                      key="transition"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.3 }}
                    >
                      <motion.p
                        initial={{ opacity: 1 }}
                        animate={{ opacity: 0.35, scale: 0.9 }}
                        transition={{ delay: 0.35, duration: 0.5 }}
                        className="text-lg font-bold uppercase tracking-wide text-white/70"
                      >
                        {titleTransition.before.grade}
                      </motion.p>
                      <ArrowDown className="mx-auto my-1 h-4 w-4 text-white/30" />
                      <motion.p
                        initial={{ opacity: 0, scale: 0.6 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.4, type: "spring", stiffness: 260, damping: 16 }}
                        className="text-3xl font-black uppercase tracking-wide"
                        style={{ color: theme.secondary, textShadow: rankTextGlow(theme.glow, 24) }}
                      >
                        {titleTransition.after.grade}
                      </motion.p>
                    </motion.div>
                  )}

                  {phase === "firstGrade" && (
                    <motion.div
                      key="firstGrade"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.45, ease: EASE }}
                    >
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/50">
                        Premier grade
                      </p>
                      <motion.p
                        initial={{ opacity: 0, scale: 0.6 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.15, type: "spring", stiffness: 260, damping: 16 }}
                        className="mt-1 text-3xl font-black uppercase tracking-wide"
                        style={{ color: theme.secondary, textShadow: rankTextGlow(theme.glow, 24) }}
                      >
                        {titleTransition.after.grade}
                      </motion.p>
                    </motion.div>
                  )}

                  {phase === "next" && (
                    <motion.div
                      key="next"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.5, ease: EASE }}
                    >
                      {titleTransition.after.isMax ? (
                        <p className="text-sm font-bold text-white/70">Grade suprême atteint</p>
                      ) : (
                        <>
                          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/50">
                            Prochain objectif
                          </p>
                          <p className="mt-1 text-2xl font-black uppercase tracking-wide text-white">
                            {nextGradeLabel(titleTransition.after)}
                          </p>
                        </>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </Section>
          ) : showFight ? null : (
            <Section delay={0.28}>
              <div className="mt-5 rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                <MasteryBar
                  percent={
                    titleTransition.after.isMax
                      ? 100
                      : ((titleTransition.after.xp - titleTransition.after.xpCurrentThreshold) /
                          Math.max(
                            1,
                            (titleTransition.after.xpNextThreshold ??
                              titleTransition.after.xpCurrentThreshold) -
                              titleTransition.after.xpCurrentThreshold,
                          )) *
                        100
                  }
                  colors={theme}
                  segments={5}
                  height={10}
                  showLabel={false}
                />
                <p className="mt-2 text-right text-[10px] text-white/40">
                  {titleTransition.after.isMax
                    ? "Grade suprême atteint"
                    : `Encore ${titleTransition.after.xpToNext} XP avant ${nextGradeLabel(titleTransition.after)}`}
                </p>
              </div>
            </Section>
          )}

          {/* Record personnel */}
          {hasPr && !rewardPending && (
            <Section delay={0.55}>
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2.5">
                <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
                <p className="text-xs font-semibold text-amber-100">
                  Nouveau record personnel dans cette séance !
                </p>
              </div>
            </Section>
          )}

          {/* CTA */}
          <Section delay={0.72}>
            <div className="mt-6">
              <button
                type="button"
                onClick={onContinue}
                className="w-full rounded-xl bg-gradient-primary py-3 text-sm font-semibold text-primary-foreground shadow-glow"
              >
                Continuer
              </button>
            </div>
          </Section>
        </motion.div>
      </div>
    </Portal>
  );
}
