import { describe, expect, it } from "vitest";
import { CourseWorkoutEngine } from "./courseEngine";

describe("CourseWorkoutEngine.formatLiveSegment", () => {
  it("reformate un segment live modifié par l'utilisateur en SessionSegment d'affichage", () => {
    const formatted = CourseWorkoutEngine.formatLiveSegment!({
      label: "Endurance fondamentale",
      metrics: { distance_m: 6200, pace_min_per_km: 5.8 },
      completed: true,
    });
    expect(formatted.label).toBe("Endurance fondamentale");
    expect(formatted.stats).toEqual(
      expect.arrayContaining([
        { label: "Distance", value: "6.20 km" },
        { label: "Statut", value: "Réalisé" },
      ]),
    );
  });

  it("formatLiveSegment affiche telle quelle une métrique inconnue (robustesse future)", () => {
    const formatted = CourseWorkoutEngine.formatLiveSegment!({
      label: "Segment personnalisé",
      metrics: { effort_note: "dur mais faisable" },
      completed: false,
    });
    expect(formatted.stats).toEqual([{ label: "effort_note", value: "dur mais faisable" }]);
  });
});
