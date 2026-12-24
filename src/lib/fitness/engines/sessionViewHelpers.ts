// Helpers partagés par les disciplines hors musculation. Convention : leurs segments vivent sous
// `metadata.segments` et sont relus tels quels, sans re-dérivation.

import { SEGMENT_METRIC_CONFIG } from "@/lib/fitness/segmentStats";
import type { LiveSegmentRow, SessionSegment, SessionStat, WorkoutRecordDraft } from "./types";

/** Relit les segments stockés dans metadata.segments (voir convention
 *  ci-dessus). Retourne [] si absents ou malformés — ne doit jamais
 *  planter l'affichage sur une ligne historique ancienne/inattendue. */
export function segmentsFromMetadata(record: WorkoutRecordDraft): SessionSegment[] {
  const raw = (record.metadata as { segments?: unknown } | undefined)?.segments;
  return Array.isArray(raw) ? (raw as SessionSegment[]) : [];
}

/** Stat "Durée" commune à toute discipline, + stats additionnelles
 *  propres au moteur appelant (ex: "Activité", "Type de séance"). */
export function baseSummaryStats(
  record: WorkoutRecordDraft,
  extra: SessionStat[] = [],
): SessionStat[] {
  return [{ label: "Durée", value: `${record.duration_minutes} min` }, ...extra];
}

/** Reformate un segment live (ajouté ou édité pendant la séance) en segment d'affichage, pour
 *  resynchroniser `workouts.metadata.segments` à la clôture. */
export function genericFormatLiveSegment(segment: LiveSegmentRow): SessionSegment {
  const stats: SessionStat[] = [];
  const metrics: Record<string, number> = {};
  const raw = segment.metrics ?? {};

  // Libellé et format de SEGMENT_METRIC_CONFIG quand la clé est connue, clé brute sinon.
  for (const [key, value] of Object.entries(raw)) {
    const config = typeof value === "number" ? SEGMENT_METRIC_CONFIG[key] : undefined;
    if (config) {
      stats.push({ label: config.label, value: config.format(value as number) });
    } else {
      stats.push({ label: key, value: String(value) });
    }
    if (typeof value === "number") metrics[key] = value;
  }
  if (segment.completed) stats.push({ label: "Statut", value: "Réalisé" });

  return { label: segment.label, stats, metrics };
}
