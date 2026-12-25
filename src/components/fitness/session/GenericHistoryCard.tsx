// Carte d'historique de toute discipline autre que la musculation (WorkoutCard) : ses statistiques et
// son détail viennent de `toSessionView`, déclaré par le moteur de la discipline.
import { useState } from "react";
import { Clock, Layers, Sparkles } from "lucide-react";
import { RepeatLiveConfirmDialog } from "@/components/fitness/RepeatLiveConfirmDialog";
import { useStartGenericActiveWorkout } from "@/hooks/useGenericActiveSession";
import { adaptWorkoutRow, type PersistedWorkoutRow } from "@/lib/fitness/engines/adaptRow";
import { ENGINE_REGISTRY } from "@/lib/fitness/engines/registry";
import type { DisciplineId } from "@/lib/fitness/engines/types";
import { groupByExerciseLabel } from "@/lib/fitness/segmentStats";
import { GenericHistoryExerciseList } from "./GenericHistoryExerciseList";
import { HistoryCard } from "./HistoryCard";

export function GenericHistoryCard({
  workout,
}: {
  workout: PersistedWorkoutRow & {
    id: string;
    date: string;
    discipline: string;
    created_at?: string | null;
  };
}) {
  const [confirmRepeat, setConfirmRepeat] = useState(false);
  const repeatLive = useStartGenericActiveWorkout();

  const engine = ENGINE_REGISTRY[workout.discipline as DisciplineId];
  if (!engine?.toSessionView) return null;

  const draft = adaptWorkoutRow(workout, engine.id);
  const view = engine.toSessionView(draft);

  return (
    <HistoryCard
      workout={workout}
      engine={engine}
      analysisVariant="generic"
      tiles={[
        {
          key: "exos",
          icon: <Layers className="h-3.5 w-3.5" />,
          label: "Exos",
          value: `${groupByExerciseLabel(view.segments).length}`,
        },
        ...view.summaryStats.map((stat, i) => ({
          key: `${stat.label}-${i}`,
          icon: i === 0 ? <Clock className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />,
          label: stat.label,
          value: stat.value,
        })),
      ]}
      summary={
        <div className="relative mt-4">
          <GenericHistoryExerciseList
            view={view}
            discipline={engine.id}
            sessionDate={workout.date}
          />
        </div>
      }
      repeatPending={repeatLive.isPending}
      onRepeat={() => setConfirmRepeat(true)}
    >
      {confirmRepeat && (
        <RepeatLiveConfirmDialog
          workoutName={workout.name || "cette séance"}
          onConfirm={() => {
            setConfirmRepeat(false);
            if (repeatLive.isPending) return;
            repeatLive.mutate({
              draft,
              seedSegments: view.segments.map((seg) => ({
                label: seg.label,
                metrics: seg.metrics ?? {},
              })),
            });
          }}
          onCancel={() => setConfirmRepeat(false)}
        />
      )}
    </HistoryCard>
  );
}
