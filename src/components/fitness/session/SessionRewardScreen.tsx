import { motion } from "framer-motion";
import { Trophy, Undo2 } from "lucide-react";
import { Confetti } from "@/components/fitness/session/WorkoutCelebration";
import { GhostFightPanel, StatChanges } from "@/components/fitness/session/GhostFightPanel";
import { Portal } from "@/components/Portal";
import { APP_THEME as theme, glowShadow } from "@/components/rpg/appTheme";
import { useAuth } from "@/hooks/use-auth";
import { useSessionFight } from "@/hooks/usePlayerCard";
import { useProfile } from "@/hooks/useProfile";

const EASE = [0.22, 1, 0.36, 1] as const;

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
 * Écran de fin de séance : le combat contre ton fantôme (la séance précédente du même nom), ce que la
 * séance a fait bouger sur ta carte, et les records battus. Sans fantôme (cours, première fois), un
 * trophée et les mêmes faits.
 *
 * Tout est calculé sur l'appareil : l'écran est complet hors connexion, il n'attend jamais le serveur.
 */
export function SessionRewardScreen({
  workoutId,
  recordCount,
  onContinue,
  onResume,
}: {
  workoutId: string;
  /** Records personnels battus pendant CETTE séance (`computeRecordsBySession`). */
  recordCount: number;
  onContinue: () => void;
  /** Terminée trop tôt : elle repart où elle en était. Absent pour une séance notée après coup. */
  onResume?: () => void;
}) {
  const { user } = useAuth();
  const { ready, fight, changes } = useSessionFight(workoutId);
  const { pseudo, avatarUrl } = useProfile(user?.email?.split("@")[0] ?? "Toi");

  return (
    <Portal>
      <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/80 px-4 py-8 backdrop-blur-sm">
        <Confetti />

        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: EASE }}
          className="relative w-full max-w-sm overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-b from-[#161311] to-[#0b0a09] px-6 pb-6 pt-3"
          style={{ boxShadow: glowShadow(theme.glow, -20, 80, -24) }}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-48"
            style={{
              background: `radial-gradient(120% 100% at 50% 0%, ${theme.glow} 0%, transparent 70%)`,
            }}
          />

          {!ready ? (
            <div aria-busy="true" className="min-h-[260px]" />
          ) : fight ? (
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
              <div className="relative pt-10 text-center">
                <Trophy
                  aria-hidden
                  strokeWidth={1.25}
                  className="mx-auto h-28 w-28 text-primary-glow"
                  style={{ filter: `drop-shadow(0 12px 28px ${theme.glow})` }}
                />
                <h2 className="mt-6 text-2xl font-extrabold tracking-tight text-white">
                  Séance terminée !
                </h2>
                <StatChanges changes={changes} />
              </div>
            </Section>
          )}

          {recordCount > 0 && (
            <Section delay={0.55}>
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2.5">
                <Trophy aria-hidden className="h-4 w-4 shrink-0 text-amber-300" />
                <p className="text-[13px] font-semibold text-amber-100">
                  {recordCount > 1
                    ? `${recordCount} records battus dans cette séance !`
                    : "Un record battu dans cette séance !"}
                </p>
              </div>
            </Section>
          )}

          <Section delay={0.72}>
            <button
              type="button"
              onClick={onContinue}
              className="mt-6 w-full rounded-xl bg-gradient-primary py-3 text-sm font-semibold text-primary-foreground shadow-glow"
            >
              Continuer
            </button>
            {onResume && (
              <button
                type="button"
                onClick={onResume}
                className="-mb-2 mt-1 flex h-12 w-full items-center justify-center gap-2 text-[14.5px] font-semibold text-white/85 active:opacity-70"
              >
                <Undo2 aria-hidden className="h-4 w-4 text-primary-glow" />
                Pas fini ? Reprendre la séance
              </button>
            )}
          </Section>
        </motion.div>
      </div>
    </Portal>
  );
}
