// Carte d'historique d'une séance de musculation : statistiques, exploits, puis détail par exercice.
import { useMemo, useState } from "react";
import {
  BarChart3,
  ChevronRight,
  ClipboardList,
  Clock,
  Dumbbell,
  Flame,
  Layers,
  Plus,
  Trash2,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { useDeleteExercises, type useWorkouts } from "@/hooks/use-fitness";
import { useLatestBodyWeight } from "@/hooks/useLatestBodyWeight";
import { formatEstimatedKcal } from "@/lib/fitness/calories";
import type { SessionRecord } from "@/lib/fitness/chronicles";
import { estimateSessionCalories } from "@/lib/fitness/eat";
import { ENGINE_REGISTRY } from "@/lib/fitness/engines/registry";
import { exerciseThumbnail } from "@/lib/fitness/exerciseLibrary";
import { plausibleDurationMinutes } from "@/lib/fitness/sessionDuration";
import { formatTonnage, workoutTonnage } from "@/lib/fitness/strength";
import { describeEffort, heldSeconds } from "@/lib/fitness/timedSets";
import { buildGroups, type ExerciseGroup } from "@/lib/fitness/workoutGrouping";
import type { ExerciseStats } from "@/utils/fitness/exercise-stats";
import { AddExerciseModal } from "./AddExerciseModal";
import { ExerciseSheet } from "./ExerciseSheet";
import { CollapsibleExercises } from "./session/CollapsibleExercises";
import { HistoryCard } from "./session/HistoryCard";
import { SessionHighlights, type HighlightSpec } from "./session/SessionHighlights";
import { SessionRecordsBlock } from "./session/SessionRecordsBlock";

export type WorkoutRow = NonNullable<ReturnType<typeof useWorkouts>["data"]>[number];

const UNKNOWN_GYM = "Salle inconnue";

export function WorkoutCard({
  w,
  stats,
  imageUrls,
  sessionRecords,
  previousTonnage,
  onRepeatLive,
  onOpenFromTemplate,
  onSaveAsTemplate,
  onOpenChronicle,
}: {
  w: WorkoutRow;
  stats: ExerciseStats;
  imageUrls: Map<string, string> | undefined;
  /** Records tombés PENDANT cette séance (`computeRecordsBySession`). */
  sessionRecords: SessionRecord[];
  /** Tonnage de la séance de musculation précédente. */
  previousTonnage: number | undefined;
  /** H1 : relance la séance en LIVE (pré-remplie). */
  onRepeatLive: (w: WorkoutRow) => void;
  /** Saisie rétroactive à partir de cette séance. */
  onOpenFromTemplate: (w: WorkoutRow) => void;
  /** Crée un modèle réutilisable à partir de cette séance. */
  onSaveAsTemplate: (w: WorkoutRow) => void;
  /** LOT C1 : ouvre la chronique immersive (page plein écran) de cette séance. */
  onOpenChronicle: (w: WorkoutRow) => void;
}) {
  const deleteExercises = useDeleteExercises();
  const { data: bodyWeightKg } = useLatestBodyWeight();

  const [groupToDelete, setGroupToDelete] = useState<ExerciseGroup | null>(null);
  const [statsTarget, setStatsTarget] = useState<ExerciseGroup | null>(null);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  // Liste repliée par défaut : les exploits se lisent avant le détail.
  const [exercisesOpen, setExercisesOpen] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  const groups = useMemo(() => buildGroups(w.exercises ?? []), [w.exercises]);
  const gym = w.gym_location || UNKNOWN_GYM;
  // Séance hybride : blocs course / cardio / HYROX recopiés dans metadata.segments à la clôture.
  const segments = Array.isArray(w.metadata?.segments)
    ? (w.metadata.segments as Array<{
        label: string;
        stats?: Array<{ label: string; value: string }>;
      }>)
    : [];

  const tonnage = Math.round(workoutTonnage(w.exercises ?? []));
  const duration = plausibleDurationMinutes(w.duration_minutes) ?? 0;
  // Fondée sur le temps actif des séries validées, pas sur la durée (cf. eat.ts).
  const calories = estimateSessionCalories(w, bodyWeightKg ?? null)?.kcal ?? null;
  const deleteLabel =
    groupToDelete && groupToDelete.totalSeries > 1 ? "séries supprimées" : "série supprimée";

  return (
    <HistoryCard
      workout={w}
      engine={ENGINE_REGISTRY.muscu}
      analysisVariant="muscu"
      badge={
        segments.length > 0 && (
          <span className="inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold tracking-normal text-amber-400">
            Hybride
          </span>
        )
      }
      tiles={[
        {
          key: "duree",
          icon: <Clock className="h-3.5 w-3.5" />,
          label: "Durée",
          value: duration > 0 ? `${duration}` : "—",
          unit: duration > 0 ? "min" : undefined,
        },
        {
          key: "tonnage",
          icon: <TrendingUp className="h-3.5 w-3.5" />,
          label: "Tonnage",
          value: tonnage > 0 ? formatTonnage(tonnage) : "—",
        },
        {
          key: "calories",
          icon: <Flame className="h-3.5 w-3.5" />,
          label: "Calories",
          value: calories != null ? formatEstimatedKcal(calories) : "—",
          unit: calories != null ? "kcal" : undefined,
        },
        {
          key: "exos",
          icon: <Layers className="h-3.5 w-3.5" />,
          label: "Exos",
          value: `${groups.length}`,
        },
      ]}
      summary={
        <>
          <SessionHighlights
            items={highlightsOf(groups, sessionRecords.length, tonnage, previousTonnage)}
          />
          <SessionRecordsBlock
            records={sessionRecords.map((r) => ({
              key: r.key,
              name: r.name,
              valueLabel: `${r.weight} kg`,
              deltaLabel: r.previousWeight != null ? `+${r.weight - r.previousWeight} kg` : null,
            }))}
          />
        </>
      }
      menuActions={[
        {
          icon: ClipboardList,
          label: "Enregistrer comme séance sauvegardée",
          onClick: () => onSaveAsTemplate(w),
        },
        {
          icon: Plus,
          label: "Enregistrer comme séance passée",
          onClick: () => onOpenFromTemplate(w),
        },
      ]}
      onRepeat={() => onRepeatLive(w)}
      onOpenChronicle={() => onOpenChronicle(w)}
    >
      {groups.length > 0 && (
        <CollapsibleExercises
          count={groups.length}
          open={exercisesOpen}
          onToggle={() => setExercisesOpen((v) => !v)}
        >
          <ul className="space-y-3">
            {groups.map((g) => {
              const imgUrl = exerciseThumbnail(
                g.name,
                g.imagePath ? imageUrls?.get(g.imagePath) : null,
              );
              const gymPR = stats.prByGym.get(gym)?.get(g.key) ?? null;
              const isPR =
                g.maxWeight != null && g.maxWeight === (gymPR ?? stats.prByName.get(g.key));
              const isOpen = expandedKeys.has(g.key);
              return (
                <li
                  key={g.key}
                  className="overflow-hidden rounded-2xl border border-white/5 bg-white/[0.03]"
                >
                  {/* En-tête exercice — ligne cliquable entière */}
                  <div
                    className="flex cursor-pointer select-none items-center gap-3 p-3"
                    onClick={() => {
                      setExpandedKeys((prev) => {
                        const next = new Set(prev);
                        if (next.has(g.key)) next.delete(g.key);
                        else next.add(g.key);
                        return next;
                      });
                    }}
                  >
                    {imgUrl ? (
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
                        <img
                          src={imgUrl}
                          alt={g.name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    ) : g.imagePath ? (
                      <div className="h-14 w-14 shrink-0 animate-pulse rounded-xl bg-muted" />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 text-primary/70">
                        <Dumbbell className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[15px] font-bold leading-tight tracking-tight break-words">
                        {g.name}
                      </h3>
                      <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80">
                        {g.totalSeries} {g.totalSeries > 1 ? "séries" : "série"}
                        {g.maxWeight != null && (
                          <>
                            <span className="mx-1.5 text-muted-foreground/40">·</span>
                            max {g.maxWeight} kg
                          </>
                        )}
                        {g.volume > 0 && (
                          <>
                            <span className="mx-1.5 text-muted-foreground/40">·</span>
                            <span className="text-muted-foreground/60">
                              {g.volume >= 1000 ? `${(g.volume / 1000).toFixed(1)}k` : g.volume} kg
                            </span>
                          </>
                        )}
                      </p>
                      {gymPR != null && gym !== UNKNOWN_GYM && (
                        <p className="mt-0.5 text-[10px] font-medium text-primary/80">
                          Record {gym} : {gymPR} kg
                        </p>
                      )}
                    </div>

                    <ChevronRight
                      className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ${isOpen ? "rotate-90" : ""}`}
                    />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setStatsTarget(g);
                      }}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary transition-all active:scale-90"
                      aria-label="Statistiques"
                    >
                      <BarChart3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setGroupToDelete(g);
                      }}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/5 text-muted-foreground transition-all active:scale-90 hover:bg-destructive/15 hover:text-destructive"
                      aria-label="Supprimer l'exercice"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Tableau des séries — accordéon */}
                  <div
                    className="overflow-hidden transition-all duration-300 ease-out"
                    style={{
                      maxHeight: isOpen ? "800px" : "0px",
                      opacity: isOpen ? 1 : 0,
                    }}
                  >
                    <div className="mx-3 mb-3 overflow-hidden rounded-xl border border-white/5 bg-black/20">
                      <div className="grid grid-cols-[56px_1fr_1fr] border-b border-white/5 bg-white/[0.02] py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                        <div className="text-center">Série</div>
                        <div className="text-center">
                          {g.series.every((s) => heldSeconds(s) !== null) ? "Temps" : "Reps"}
                        </div>
                        <div className="text-center">Kg</div>
                      </div>
                      <ul className="divide-y divide-white/5">
                        {g.series.map((s) => {
                          const isMax = s.weight != null && s.weight === g.maxWeight && isPR;
                          return (
                            <li
                              key={`${s.sourceId}-${s.index}`}
                              className="grid grid-cols-[56px_1fr_1fr] items-center py-2.5 text-sm tabular-nums"
                            >
                              <div className="flex items-center justify-center">
                                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-[11px] font-bold text-primary">
                                  {s.index}
                                </span>
                              </div>
                              <div className="text-center font-semibold">
                                {describeEffort(s) ?? "—"}
                              </div>
                              <div className="flex items-center justify-center gap-1 text-center font-semibold">
                                {s.weight ?? "—"}
                                {isMax && <Trophy className="h-3 w-3 text-warning" />}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                      {/* Récap tonnage */}
                      {g.volume > 0 && (
                        <div className="flex items-center justify-between border-t border-white/5 bg-white/[0.02] px-3 py-2 text-[11px]">
                          <span className="uppercase tracking-wider text-muted-foreground/70">
                            Tonnage
                          </span>
                          <span className="font-bold tabular-nums">{formatTonnage(g.volume)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </CollapsibleExercises>
      )}

      {/* Blocs hybrides (course/cardio/HYROX/autre) — lecture seule, même
          principe que l'accordéon d'exercices ci-dessus mais sans édition
          rétroactive (hors périmètre de cette itération). */}
      {segments.length > 0 && (
        <div className="px-4 pb-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
            Blocs
          </p>
          <ul className="space-y-2">
            {segments.map((seg, i) => (
              <li
                key={`${seg.label}-${i}`}
                className="rounded-2xl border border-white/5 bg-white/[0.03] p-3"
              >
                <p className="text-sm font-semibold">{seg.label}</p>
                {(seg.stats ?? []).length > 0 && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {(seg.stats ?? []).map((s) => `${s.label} : ${s.value}`).join(" · ")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Ajouter un exercice */}
      <div className="px-4 pb-4">
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] py-3 text-xs font-medium text-muted-foreground transition-all active:scale-[0.99] hover:border-primary/30 hover:bg-primary/5 hover:text-primary"
        >
          <Plus className="h-3.5 w-3.5" />
          Ajouter un exercice
        </button>
      </div>

      {w.notes && (
        <p className="mx-5 mb-4 rounded-2xl bg-white/[0.03] px-4 py-3 text-xs italic leading-relaxed text-muted-foreground">
          {w.notes}
        </p>
      )}

      {statsTarget && (
        <ExerciseSheet
          exerciseName={statsTarget.name}
          exerciseKey={statsTarget.key}
          stats={stats}
          onClose={() => setStatsTarget(null)}
        />
      )}

      {groupToDelete && (
        <ConfirmDialog
          title={`Supprimer « ${groupToDelete.name} » ?`}
          message={`${groupToDelete.totalSeries} ${deleteLabel}.`}
          confirmLabel="Supprimer"
          onConfirm={() => {
            deleteExercises.mutate(groupToDelete.sourceIds);
            setGroupToDelete(null);
          }}
          onCancel={() => setGroupToDelete(null)}
        />
      )}

      {showAddModal && <AddExerciseModal workoutId={w.id} onClose={() => setShowAddModal(false)} />}
    </HistoryCard>
  );
}

/** « Moments forts » : records, tonnage comparé à la séance précédente, plus grosse charge. */
function highlightsOf(
  groups: ExerciseGroup[],
  recordCount: number,
  tonnage: number,
  previousTonnage = 0,
): HighlightSpec[] {
  const items: HighlightSpec[] = [];
  if (recordCount > 0) {
    items.push({
      key: "records",
      emoji: "🏆",
      label: recordCount > 1 ? `${recordCount} nouveaux records` : "1 nouveau record",
    });
  }
  const delta =
    previousTonnage > 0 ? Math.round(((tonnage - previousTonnage) / previousTonnage) * 100) : 0;
  if (delta !== 0) {
    items.push({
      key: "tonnage-delta",
      emoji: "📈",
      label: `${delta > 0 ? "+" : ""}${delta}% de tonnage`,
    });
  }
  const heaviest = groups.reduce<ExerciseGroup | null>(
    (best, g) => (g.maxWeight != null && g.maxWeight > (best?.maxWeight ?? -Infinity) ? g : best),
    null,
  );
  if (heaviest) {
    items.push({
      key: "heaviest",
      emoji: "🎯",
      label: `Plus grosse charge : ${heaviest.maxWeight} kg — ${heaviest.name}`,
    });
  }
  return items;
}
