// ============================================================
// LES CHRONIQUES — Module « Progression » : la page Progrès (`ProgressView`), la même que
// `/progression`. Seule différence : une séance s'y déplie en carte complète, avec ses actions
// (refaire en live, modèle, Chronique immersive).
// ============================================================

import { useMemo } from "react";
import { WorkoutCard, type WorkoutRow } from "@/components/fitness/WorkoutCard";
import { GenericHistoryCard } from "@/components/fitness/session/GenericHistoryCard";
import { ProgressView } from "@/components/progress/ProgressView";
import { computeRecordsBySession } from "@/lib/fitness/chronicles";
import { ENGINE_REGISTRY } from "@/lib/fitness/engines/registry";
import type { DisciplineId } from "@/lib/fitness/engines/types";
import { previousTonnageBySession } from "@/lib/fitness/progress";
import type { ExerciseStats } from "@/utils/fitness/exercise-stats";

interface Props {
  workouts: WorkoutRow[];
  stats: ExerciseStats;
  imageUrls: Map<string, string> | undefined;
  onRepeatLive: (w: WorkoutRow) => void;
  onOpenFromTemplate: (w: WorkoutRow) => void;
  onSaveAsTemplate: (w: WorkoutRow) => void;
  onOpenChronicle: (w: WorkoutRow) => void;
}

export function ProgressionModule({ workouts, ...card }: Props) {
  const { recordsBySession, previousTonnage } = useMemo(
    () => ({
      recordsBySession: computeRecordsBySession(
        workouts.filter((w) => (w.discipline ?? "muscu") === "muscu"),
      ),
      previousTonnage: previousTonnageBySession(workouts),
    }),
    [workouts],
  );
  return (
    <ProgressView
      title={<h2 className="text-[24px] font-extrabold leading-tight tracking-tight">Progrès</h2>}
      renderSession={(w) =>
        ENGINE_REGISTRY[(w.discipline as DisciplineId | null) ?? "muscu"]?.toSessionView ? (
          <GenericHistoryCard workout={w} />
        ) : (
          <WorkoutCard
            w={w}
            {...card}
            sessionRecords={recordsBySession.get(w.id) ?? []}
            previousTonnage={previousTonnage.get(w.id)}
          />
        )
      }
    />
  );
}
