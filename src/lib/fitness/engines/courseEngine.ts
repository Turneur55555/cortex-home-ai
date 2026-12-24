// Discipline « Course » : distance, allure, zones cardiaques, dénivelé. Jamais de séries ni de charge.
import { baseSummaryStats, segmentsFromMetadata } from "./sessionViewHelpers";
import { formatPace } from "@/lib/fitness/pace";
import { describeZone } from "@/lib/fitness/heartRateZones";
import { SEGMENT_METRIC_CONFIG } from "@/lib/fitness/segmentStats";
import type { DisciplineEngine, LiveSegmentRow, SessionSegment, SessionStat } from "./types";

/** Repère général de cadence, indépendant du niveau et du type de séance. */
const CADENCE_TARGET = "170-185 pas/min";

const SESSION_TYPE_LABEL: Record<string, string> = {
  endurance_fondamentale: "Endurance fondamentale",
  sortie_longue: "Sortie longue",
  footing_recuperation: "Footing récupération",
  fractionne: "Fractionné",
  vma: "VMA",
  tempo: "Tempo",
  seuil: "Seuil",
  cotes: "Travail en côtes",
  prep_5k: "Préparation 5 km",
  prep_10k: "Préparation 10 km",
  prep_semi: "Préparation Semi-Marathon",
  prep_marathon: "Préparation Marathon",
  allure_specifique: "Travail d'allure spécifique",
};

/** Segment live → segment d'affichage. Toute clé inconnue est affichée telle quelle. */
function formatLiveSegment(segment: LiveSegmentRow): SessionSegment {
  const stats: SessionStat[] = [];
  // Miroir numérique : sans lui, la séance perdrait sa colonne de métriques dans l'historique.
  const metrics: Record<string, number> = {};
  const m = segment.metrics ?? {};
  const known = new Set(["distance_m", "pace_min_per_km", "zone", "elevation_m", "max_heart_rate"]);

  if (typeof m.distance_m === "number") {
    stats.push({ label: "Distance", value: `${(m.distance_m / 1000).toFixed(2)} km` });
    metrics.distance_m = m.distance_m;
  }
  if (typeof m.pace_min_per_km === "number") {
    stats.push({ label: "Allure", value: formatPace(m.pace_min_per_km) });
    metrics.pace_min_per_km = m.pace_min_per_km;
  }
  if (typeof m.zone === "number") {
    const maxHr = typeof m.max_heart_rate === "number" ? m.max_heart_rate : undefined;
    stats.push({ label: "Zone FC cible", value: describeZone(m.zone as 1 | 2 | 3 | 4 | 5, maxHr) });
  }
  if (typeof m.elevation_m === "number") {
    stats.push({ label: "Dénivelé+", value: `${m.elevation_m} m` });
    metrics.elevation_m = m.elevation_m;
  }
  for (const [key, value] of Object.entries(m)) {
    if (known.has(key)) continue;
    const config = SEGMENT_METRIC_CONFIG[key];
    if (config && typeof value === "number") {
      stats.push({ label: config.label, value: config.format(value) });
      metrics[key] = value;
    } else {
      stats.push({ label: key, value: String(value) });
    }
  }
  if (segment.completed) stats.push({ label: "Statut", value: "Réalisé" });

  return { label: segment.label, stats, metrics };
}

export const CourseWorkoutEngine: DisciplineEngine = {
  id: "course",
  label: "Course",
  icon: "Footprints",
  accentClassName: "text-emerald-400",

  formatLiveSegment,

  // Distance + allure (+ FC) pour toute répétition ; une côte se décrit par son temps et son dénivelé.
  repMetricKeysFor(exerciseLabel) {
    return /mont[ée]e|c[ôo]te|hill/i.test(exerciseLabel)
      ? ["duration_s", "elevation_m", "heart_rate_bpm"]
      : ["distance_m", "pace_min_per_km", "heart_rate_bpm"];
  },

  toSessionView(record) {
    const metadata = record.metadata ?? {};
    const sessionType = (metadata.sessionType as string | undefined) ?? "endurance_fondamentale";
    const extra: SessionStat[] = [
      { label: "Type de séance", value: SESSION_TYPE_LABEL[sessionType] ?? sessionType },
      {
        label: "Cadence cible",
        value: typeof metadata.cadenceTarget === "string" ? metadata.cadenceTarget : CADENCE_TARGET,
      },
    ];
    if (typeof metadata.recoveryHoursEstimate === "number") {
      extra.push({
        label: "Récupération estimée",
        value: `~${metadata.recoveryHoursEstimate} h avant une séance intense`,
      });
    }
    return {
      title: record.name,
      summaryStats: baseSummaryStats(record, extra),
      segments: segmentsFromMetadata(record),
      notes: record.notes,
    };
  },
};
