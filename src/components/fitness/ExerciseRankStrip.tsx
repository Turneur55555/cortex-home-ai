import { useState } from "react";
import { motion } from "framer-motion";
import { ExerciseRankBadge } from "./ExerciseRankBadge";
import { ExerciseSheet } from "./ExerciseSheet";
import { useExerciseProgression } from "@/hooks/useExerciseProgression";
import { gradeName } from "@/lib/fitness/rpg/grade";
import type { ExerciseStats } from "@/utils/fitness/exercise-stats";

function MiniRankTile({ name, onOpen }: { name: string; onOpen: () => void }) {
  const { rank, sessionCount, isLoading } = useExerciseProgression(name);

  // Ne jamais afficher un rang par défaut ("Mortel") avant que le vrai rang
  // ne soit résolu — squelette neutre le temps du chargement.
  if (isLoading || !rank) {
    return (
      <div className="flex w-full flex-col items-center gap-2 rounded-2xl border border-white/10 p-3">
        <div className="aspect-[4/5] w-16 animate-pulse rounded-2xl bg-white/5" />
        <div className="h-2 w-16 animate-pulse rounded-full bg-white/5" />
      </div>
    );
  }

  const { colors } = rank.rank;

  return (
    <button
      onClick={onOpen}
      className="flex w-full flex-col items-center gap-2 rounded-2xl border p-3 text-left transition-transform hover:scale-[1.02]"
      style={{
        borderColor: colors.primary + "55",
        background: `linear-gradient(180deg, ${colors.primary}15 0%, transparent 60%), #0b0b0f`,
      }}
    >
      <ExerciseRankBadge rank={rank} size={64} />
      <div className="w-full text-center">
        <p className="truncate text-[10px] font-semibold text-white/70">{name}</p>
        <p className="mt-0.5 font-serif text-xs font-bold" style={{ color: colors.text }}>
          {gradeName(rank.rank.key, rank.levelInRank)}
        </p>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/5">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${rank.progress * 100}%` }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            className="h-full rounded-full"
            style={{ background: colors.gradient }}
          />
        </div>
        <p className="mt-1 text-[9px] text-white/40">
          {sessionCount} séance{sessionCount > 1 ? "s" : ""}
        </p>
      </div>
    </button>
  );
}

/** Grille des rangs par exercice ; un appui ouvre la fiche de l'exercice. */
export function ExerciseRankStrip({
  exerciseKeys,
  stats,
}: {
  exerciseKeys: string[];
  stats: ExerciseStats;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const nameOf = (key: string) => stats.nameByKey.get(key) ?? key;

  return (
    <div className="overflow-hidden rounded-3xl border border-white/[0.06] bg-gradient-to-b from-white/[0.04] to-white/[0.01] p-4 shadow-card backdrop-blur-xl">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {exerciseKeys.map((key) => (
          <MiniRankTile key={key} name={nameOf(key)} onOpen={() => setOpenKey(key)} />
        ))}
      </div>

      {openKey && (
        <ExerciseSheet
          exerciseName={nameOf(openKey)}
          exerciseKey={openKey}
          stats={stats}
          onClose={() => setOpenKey(null)}
        />
      )}
    </div>
  );
}
