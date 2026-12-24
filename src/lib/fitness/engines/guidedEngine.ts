// Discipline « Activité accompagnée » : cours encadré (Pilates Lagree, Yoga, Mobilité, Stretching...).
// On décrit le cours suivi, jamais une prescription d'exercices.
import {
  baseSummaryStats,
  genericFormatLiveSegment,
  segmentsFromMetadata,
} from "./sessionViewHelpers";
import type { DisciplineEngine, SessionStat } from "./types";

export const ACTIVITIES = ["Pilates Lagree", "Yoga", "Mobilité", "Stretching"] as const;

export const GuidedActivityEngine: DisciplineEngine = {
  id: "guided",
  label: "Activité accompagnée",
  icon: "Sparkles",
  accentClassName: "text-violet-400",

  toSessionView(record) {
    const { intensityLabel, caloriesEstimate, recoveryHoursEstimate } = record.metadata ?? {};
    const extra: SessionStat[] = [
      {
        label: "Intensité estimée",
        value: typeof intensityLabel === "string" ? intensityLabel : "—",
      },
    ];
    if (typeof caloriesEstimate === "number") {
      extra.push({ label: "Calories estimées", value: `~${caloriesEstimate} kcal` });
    }
    if (typeof recoveryHoursEstimate === "number") {
      extra.push({ label: "Récupération conseillée", value: `~${recoveryHoursEstimate} h` });
    }
    return {
      title: record.name,
      summaryStats: baseSummaryStats(record, extra),
      segments: segmentsFromMetadata(record),
      notes: record.notes,
    };
  },

  // Un exercice Lagree se décrit par sa durée de tenue, ses répétitions et la résistance (ressorts) ;
  // un enchaînement Yoga / Mobilité / Stretching par sa durée. Jamais de charge ni de 1RM.
  repMetricKeysFor(exerciseLabel) {
    return /lagree|megaformer|pilates/i.test(exerciseLabel)
      ? ["duration_min", "reps", "resistance"]
      : ["duration_min", "reps"];
  },

  formatLiveSegment: genericFormatLiveSegment,
};
