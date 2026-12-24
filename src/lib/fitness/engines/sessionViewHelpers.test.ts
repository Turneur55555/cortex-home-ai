import { describe, expect, it } from "vitest";
import {
  baseSummaryStats,
  genericFormatLiveSegment,
  segmentsFromMetadata,
} from "./sessionViewHelpers";
import type { LiveSegmentRow, WorkoutRecordDraft } from "./types";

describe("segmentsFromMetadata", () => {
  it("relit metadata.segments tel quel", () => {
    const record: WorkoutRecordDraft = {
      discipline: "cardio",
      name: "X",
      duration_minutes: 10,
      metadata: { segments: [{ label: "Vélo", stats: [] }] },
    };
    expect(segmentsFromMetadata(record)).toEqual([{ label: "Vélo", stats: [] }]);
  });

  it("retombe sur [] si metadata.segments est absent ou malformé", () => {
    expect(segmentsFromMetadata({ discipline: "cardio", name: "X", duration_minutes: 10 })).toEqual(
      [],
    );
    expect(
      segmentsFromMetadata({
        discipline: "cardio",
        name: "X",
        duration_minutes: 10,
        metadata: { segments: "pas un tableau" },
      }),
    ).toEqual([]);
  });
});

describe("baseSummaryStats", () => {
  it("préfixe toujours par la durée, puis les stats additionnelles", () => {
    const record: WorkoutRecordDraft = { discipline: "cardio", name: "X", duration_minutes: 25 };
    expect(baseSummaryStats(record, [{ label: "Activité", value: "Rameur" }])).toEqual([
      { label: "Durée", value: "25 min" },
      { label: "Activité", value: "Rameur" },
    ]);
  });

  it("fonctionne sans stats additionnelles", () => {
    const record: WorkoutRecordDraft = { discipline: "cardio", name: "X", duration_minutes: 25 };
    expect(baseSummaryStats(record)).toEqual([{ label: "Durée", value: "25 min" }]);
  });
});

describe("genericFormatLiveSegment", () => {
  it("reformate un segment live complété en SessionSegment (stats texte + miroir numérique)", () => {
    const row: LiveSegmentRow = {
      label: "Rameur",
      metrics: { distance_m: 850, note: "dur" },
      completed: true,
    };
    // Addendum 2 (2026-07-15) : une clé connue de SEGMENT_METRIC_CONFIG passe
    // par son label/format déclarés ("Distance"/"0.85 km"), jamais la clé
    // brute — sinon le même segment affiche "Distance" avant sauvegarde et
    // "distance_m" après une séance live, rompant "même comportement". Une
    // clé inconnue ("note", pas une métrique de performance déclarée) garde
    // le fallback brut (robustesse pour une métrique future non déclarée).
    // Lot V8.2 : format distance adaptatif — sous le kilomètre on parle en
    // mètres ("850 m"), le vocabulaire réel du rameur et des postes HYROX.
    expect(genericFormatLiveSegment(row)).toEqual({
      label: "Rameur",
      stats: [
        { label: "Distance", value: "850 m" },
        { label: "note", value: "dur" },
        { label: "Statut", value: "Réalisé" },
      ],
      metrics: { distance_m: 850 },
    });
  });

  it("omet le statut Réalisé quand le segment n'est pas complété", () => {
    const row: LiveSegmentRow = {
      label: "Wall Balls",
      metrics: {},
      completed: false,
    };
    expect(genericFormatLiveSegment(row)).toEqual({ label: "Wall Balls", stats: [], metrics: {} });
  });
});
