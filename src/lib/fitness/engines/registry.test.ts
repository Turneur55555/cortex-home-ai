import { describe, expect, it } from "vitest";
import { BLOCK_ENGINES, ENGINE_REGISTRY, formatLiveSegments } from "./registry";
import type { LiveSegmentRow } from "./types";

const engines = Object.values(ENGINE_REGISTRY);

describe("ENGINE_REGISTRY", () => {
  it("chaque discipline a son entrée, sa couleur et une icône à elle", () => {
    expect(Object.keys(ENGINE_REGISTRY).sort()).toEqual(
      ["autre", "cardio", "course", "guided", "hyrox", "muscu"].sort(),
    );
    for (const [id, engine] of Object.entries(ENGINE_REGISTRY)) {
      expect(engine.id).toBe(id);
      expect(engine.accentClassName).not.toBe("");
    }
    expect(new Set(engines.map((e) => e.icon)).size).toBe(engines.length);
  });

  it("toutes les disciplines sauf la musculation peuvent être un bloc de séance", () => {
    expect(BLOCK_ENGINES.map((e) => e.id)).toEqual([
      "cardio",
      "hyrox",
      "course",
      "guided",
      "autre",
    ]);
  });

  it("une séance passée hors musculation reste affichable : titre, durée, segments", () => {
    expect(ENGINE_REGISTRY.muscu.toSessionView).toBeUndefined();
    const segments = [{ label: "Bloc", stats: [{ label: "Distance", value: "1000 m" }] }];
    for (const { id, toSessionView } of BLOCK_ENGINES) {
      const view = toSessionView!({
        discipline: id,
        name: "Ma séance",
        duration_minutes: 30,
        metadata: { segments },
      });
      expect(view.title, id).toBe("Ma séance");
      expect(view.summaryStats, id).toContainEqual({ label: "Durée", value: "30 min" });
      expect(view.segments, id).toEqual(segments);
    }
  });
});

describe("formatLiveSegments", () => {
  it("range les segments par position sans toucher à la liste reçue, et garde leur exercice", () => {
    const live: Array<LiveSegmentRow & { position: number; exerciseId?: string }> = [
      { label: "Rameur", metrics: {}, completed: true, position: 1, exerciseId: "row" },
      { label: "Running", metrics: { distance_m: 800 }, completed: false, position: 0 },
    ];
    const formatted = formatLiveSegments(live, () => "course");
    expect(formatted.map((s) => [s.label, s.exerciseId])).toEqual([
      ["Running", undefined],
      ["Rameur", "row"],
    ]);
    expect(formatted[0].metrics).toEqual({ distance_m: 800 });
    expect(live[0].label).toBe("Rameur");
  });
});
