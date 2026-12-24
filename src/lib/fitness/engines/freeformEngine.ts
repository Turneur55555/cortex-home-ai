// Discipline « Autre activité » : activité décrite en texte libre (natation, boxe, danse...).
import {
  baseSummaryStats,
  genericFormatLiveSegment,
  segmentsFromMetadata,
} from "./sessionViewHelpers";
import type { DisciplineEngine } from "./types";

export const FreeformActivityEngine: DisciplineEngine = {
  id: "autre",
  label: "Autre activité",
  icon: "Wand2",
  accentClassName: "text-amber-400",

  toSessionView(record) {
    const metadata = record.metadata ?? {};
    return {
      title: record.name,
      summaryStats: baseSummaryStats(record, [
        {
          label: "Activité",
          value: typeof metadata.activity === "string" ? metadata.activity : record.name,
        },
        {
          label: "Intensité",
          value: typeof metadata.intensity === "string" ? metadata.intensity : "—",
        },
      ]),
      segments: segmentsFromMetadata(record),
      notes: record.notes,
    };
  },

  formatLiveSegment: genericFormatLiveSegment,
};
