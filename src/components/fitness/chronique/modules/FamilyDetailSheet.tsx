// ============================================================
// LES CHRONIQUES — détail d'une famille musculaire (Les Légendes) : le total soulevé et les exercices
// construits sur la durée, avec leur record. Les exercices viennent de computeLegends(), filtrés par la
// même taxonomie muscle → famille que la carte mère (SPECIALIZATION_GROUPS).
// ============================================================

import { useMemo, useState } from "react";
import { AppSheet } from "@/components/profile/AppSheet";
import type { WorkoutRow } from "@/components/fitness/WorkoutCard";
import { ExerciseRecordStrip } from "@/components/fitness/ExerciseRecordStrip";
import { ExerciseSheet } from "@/components/fitness/ExerciseSheet";
import type { ExerciseStats } from "@/utils/fitness/exercise-stats";
import { exerciseToMuscles } from "@/lib/fitness/muscleMapping";
import { formatTonnage } from "@/lib/fitness/strength";
import {
  computeLegends,
  SPECIALIZATION_GROUPS,
  type Specialization,
} from "@/lib/fitness/chronicles";

export function FamilyDetailSheet({
  family,
  workouts,
  stats,
  onClose,
}: {
  family: Specialization;
  workouts: WorkoutRow[];
  stats: ExerciseStats;
  onClose: () => void;
}) {
  const records = useMemo(() => {
    const group = SPECIALIZATION_GROUPS.find((g) => g.id === family.id);
    if (!group) return [];
    return computeLegends(workouts, 999)
      .filter((card) => exerciseToMuscles(card.name).some((m) => group.muscles.includes(m)))
      .slice(0, 12);
  }, [family.id, workouts]);

  const [exercise, setExercise] = useState<(typeof records)[number] | null>(null);

  // La fiche REMPLACE la feuille au lieu de s'ouvrir par-dessus : une feuille ouverte (Radix) coupe les
  // appuis de tout ce qui vit hors d'elle, la fiche s'affichait sans qu'aucun bouton ne réponde.
  if (exercise) {
    return (
      <ExerciseSheet
        exerciseName={stats.nameByKey.get(exercise.key) ?? exercise.name}
        exerciseKey={exercise.key}
        stats={stats}
        onClose={() => setExercise(null)}
      />
    );
  }

  return (
    <AppSheet open onOpenChange={(o) => !o && onClose()} title={family.title} size="full">
      <div className="space-y-6 pb-4 pt-1">
        <p className="text-[34px] font-extrabold leading-none tracking-tight tabular-nums text-primary-glow">
          {family.volume > 0 ? formatTonnage(family.volume) : "0 kg"}
          <span className="mt-1.5 block text-[13px] font-normal tracking-normal text-muted-foreground">
            {family.volume > 0
              ? `soulevés en ${family.sets.toLocaleString("fr-FR")} séries`
              : "Pas encore entraîné"}
          </span>
        </p>

        <section>
          <h3 className="mb-2 text-[13px] font-bold">Tes records dans ce groupe</h3>
          {records.length === 0 ? (
            <p className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 text-center text-[13px] text-muted-foreground">
              Fais un exercice de ce groupe au moins deux fois pour le voir ici.
            </p>
          ) : (
            <ExerciseRecordStrip records={records} onOpen={setExercise} />
          )}
        </section>
      </div>
    </AppSheet>
  );
}
