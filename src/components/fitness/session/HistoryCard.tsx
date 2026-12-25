// Carte d'une séance dans la Chronologie : en-tête, menu, bilan, correction de la date et suppression.
// Commun à toutes les disciplines ; chacune fournit ses statistiques et son détail.
import { useState, type ReactNode } from "react";
import {
  BookOpen,
  MoreVertical,
  Pencil,
  Repeat,
  Sparkles,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EditableText } from "@/components/fitness/EditableText";
import { EditWorkoutScheduleModal } from "@/components/fitness/EditWorkoutScheduleModal";
import { StatTileRow, type StatTileSpec } from "@/components/fitness/StatTileRow";
import { StoredWorkoutAnalysisSheet } from "@/components/fitness/StoredWorkoutAnalysisSheet";
import type { AnalysisVariant } from "@/components/fitness/WorkoutAnalysisContent";
import { useDeleteWorkout, useUpdateWorkoutName } from "@/hooks/use-fitness";
import { useWorkoutAnalysisIndex } from "@/hooks/useWorkoutAnalyses";
import type { DisciplineEngine } from "@/lib/fitness/engines/types";
import { sessionDateLabel } from "@/lib/fitness/sessionDateLabel";
import { DisciplineBadge } from "./DisciplineIcon";

interface MenuAction {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  iconClassName?: string;
  destructive?: boolean;
}

const ROUND_BUTTON =
  "flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-muted-foreground transition-all active:scale-90 disabled:opacity-50";

export function HistoryCard({
  workout,
  engine,
  analysisVariant,
  badge,
  tiles,
  summary,
  menuActions = [],
  repeatPending = false,
  onRepeat,
  onOpenChronicle,
  children,
}: {
  workout: {
    id: string;
    name: string;
    date: string;
    created_at?: string | null;
    gym_location?: string | null;
    duration_minutes: number | null;
  };
  engine: Pick<DisciplineEngine, "icon" | "label" | "accentClassName">;
  analysisVariant: AnalysisVariant;
  badge?: ReactNode;
  tiles: StatTileSpec[];
  /** Sous les statistiques, dans l'en-tête. */
  summary?: ReactNode;
  /** Entrées de menu propres à la discipline, après « Refaire en live ». */
  menuActions?: MenuAction[];
  repeatPending?: boolean;
  onRepeat: () => void;
  onOpenChronicle?: () => void;
  children?: ReactNode;
}) {
  const updateName = useUpdateWorkoutName();
  const deleteWorkout = useDeleteWorkout();
  const { data: analysisIndex } = useWorkoutAnalysisIndex();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<"analysis" | "schedule" | "delete" | null>(null);
  const closeDialog = () => setDialog(null);

  const actions: MenuAction[] = [
    ...(analysisIndex?.has(workout.id)
      ? [
          {
            icon: Sparkles,
            iconClassName: "text-primary",
            label: "Revoir le bilan",
            onClick: () => setDialog("analysis"),
          },
        ]
      : []),
    { icon: Repeat, label: "Refaire en live", onClick: onRepeat },
    ...menuActions,
    { icon: Pencil, label: "Modifier date / durée", onClick: () => setDialog("schedule") },
    {
      icon: Trash2,
      label: "Supprimer la séance",
      destructive: true,
      onClick: () => setDialog("delete"),
    },
  ];

  return (
    <li className="overflow-hidden rounded-3xl border border-white/5 bg-gradient-to-b from-card/95 to-card/70 shadow-[0_10px_40px_-15px_rgba(0,0,0,0.6)] backdrop-blur-xl">
      <div className="relative px-5 pb-4 pt-5">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-primary/10 to-transparent"
        />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground/80">
              {sessionDateLabel(workout.date, workout.created_at)}
              {workout.gym_location && workout.gym_location !== "Salle inconnue" && (
                <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold tracking-normal text-primary">
                  {workout.gym_location}
                </span>
              )}
              <DisciplineBadge
                icon={engine.icon}
                label={engine.label}
                accentClassName={engine.accentClassName}
              />
              {badge}
            </p>
            <EditableText
              value={workout.name}
              onSave={(name) => updateName.mutate({ id: workout.id, name })}
              className="mt-1 text-xl font-bold leading-tight tracking-tight"
            />
          </div>
          <div className="relative flex shrink-0 items-center gap-1.5">
            {onOpenChronicle && (
              <button
                type="button"
                onClick={onOpenChronicle}
                className={`${ROUND_BUTTON} hover:bg-primary/15 hover:text-primary`}
                title="Ouvrir la chronique"
                aria-label="Ouvrir la chronique"
              >
                <BookOpen className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onRepeat}
              disabled={repeatPending}
              className={`${ROUND_BUTTON} hover:bg-primary/15 hover:text-primary`}
              title="Refaire cette séance (live)"
              aria-label="Refaire cette séance (live)"
            >
              <Repeat className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className={`${ROUND_BUTTON} hover:bg-white/10`}
              aria-label="Options de la séance"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-10 z-20 min-w-[180px] divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-elevated">
                {actions.map(({ icon: Icon, label, onClick, iconClassName, destructive }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onClick();
                    }}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-sm font-medium transition-colors ${
                      destructive ? "text-destructive hover:bg-destructive/10" : "hover:bg-white/5"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${iconClassName ?? (destructive ? "" : "text-muted-foreground")}`}
                    />
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="relative mt-4">
          <StatTileRow tiles={tiles} />
        </div>
        {summary}
      </div>

      {children}

      {dialog === "analysis" && (
        <StoredWorkoutAnalysisSheet
          workoutId={workout.id}
          workoutName={workout.name || "Séance"}
          variant={analysisVariant}
          onClose={closeDialog}
        />
      )}
      {dialog === "schedule" && (
        <EditWorkoutScheduleModal
          workoutId={workout.id}
          currentDate={workout.date}
          currentDurationMinutes={workout.duration_minutes}
          onClose={closeDialog}
        />
      )}
      {dialog === "delete" && (
        <ConfirmDialog
          title={`Supprimer « ${workout.name} » ?`}
          message="Cette action est irréversible. Tous les exercices seront supprimés."
          confirmLabel="Supprimer"
          onConfirm={() => {
            closeDialog();
            deleteWorkout.mutate(workout.id);
          }}
          onCancel={closeDialog}
        />
      )}
    </li>
  );
}
