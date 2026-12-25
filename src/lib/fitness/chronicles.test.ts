import { describe, it, expect } from "vitest";
import {
  computeRecordsBySession,
  computeCareer,
  computeLegends,
  computeForgotten,
  computePlateaus,
  projectVolumeToRankTier,
  type WorkoutLike,
} from "./chronicles";

// Historique de référence : 3 séances muscu échelonnées.
function w(id: string, date: string, exercises: WorkoutLike["exercises"]): WorkoutLike {
  return { id, date, name: `Séance ${id}`, duration_minutes: 60, exercises };
}

const HISTORY: WorkoutLike[] = [
  w("w1", "2026-05-01", [
    { id: "a", name: "Développé couché", weight: 80, sets: null, reps: 10 },
    { id: "b", name: "Squat", weight: 100, sets: null, reps: 5 },
  ]),
  w("w2", "2026-05-08", [
    { id: "c", name: "Développé couché", weight: 90, sets: null, reps: 8 },
    { id: "d", name: "Squat", weight: 100, sets: null, reps: 5 },
  ]),
  w("w3", "2026-05-15", [
    { id: "e", name: "Développé couché", weight: 100, sets: null, reps: 6 },
    { id: "f", name: "Squat", weight: 100, sets: null, reps: 5 },
  ]),
];

describe("computeRecordsBySession", () => {
  it("marque la première apparition comme nouvel exercice, les hausses strictes comme PR", () => {
    const map = computeRecordsBySession(HISTORY);
    expect(map.get("w1")!.every((r) => r.isNew)).toBe(true);
    const w2 = map.get("w2")!;
    expect(w2).toHaveLength(1); // le squat à 100 (égalité) ne compte pas
    expect(w2[0]).toMatchObject({ name: "Développé couché", weight: 90, isNew: false });
  });
});

describe("computeCareer", () => {
  it("additionne séances, tonnage, séries et records battus", () => {
    expect(computeCareer(HISTORY)).toEqual({
      sessions: 3,
      tonnage: 800 + 720 + 600 + 3 * 500,
      series: 6,
      prCount: 2, // DC 90 puis 100
    });
  });

  it("aucune séance : tout à zéro", () => {
    expect(computeCareer([])).toEqual({ sessions: 0, tonnage: 0, series: 0, prCount: 0 });
  });
});

describe("computeLegends", () => {
  it("construit une carte par exercice récurrent avec PR et progression", () => {
    const legends = computeLegends(HISTORY);
    const dc = legends.find((l) => l.name === "Développé couché")!;
    expect(dc.pr).toBe(100);
    expect(dc.progressionPct).toBe(25); // 80 → 100
    expect(dc.sessions).toBe(3);
    // Un exercice vu une seule fois n'est pas une légende.
    const single = computeLegends([HISTORY[0]]);
    expect(single).toHaveLength(0);
  });
});

describe("computeForgotten", () => {
  it("détecte un exercice récurrent absent depuis ≥ 21 jours, avec impact musculaire", () => {
    const now = new Date("2026-06-20T12:00:00");
    const forgotten = computeForgotten(HISTORY, now);
    expect(forgotten.length).toBeGreaterThan(0);
    const dc = forgotten.find((f) => f.name === "Développé couché")!;
    expect(dc.daysSince).toBe(36);
    expect(dc.impact).toContain("Pectoraux");
  });

  it("ne signale rien si tout est récent", () => {
    const now = new Date("2026-05-16T12:00:00");
    expect(computeForgotten(HISTORY, now)).toHaveLength(0);
  });
});

describe("computePlateaus", () => {
  it("détecte un plateau (≥3 séances sans hausse) sur un exercice encore actif", () => {
    const stalled: WorkoutLike[] = [
      ...HISTORY,
      w("w4", "2026-05-22", [{ id: "g", name: "Squat", weight: 100, sets: null, reps: 5 }]),
    ];
    const now = new Date("2026-05-25T12:00:00");
    const plateaus = computePlateaus(stalled, now);
    expect(plateaus).toHaveLength(1);
    expect(plateaus[0]).toMatchObject({ name: "Squat", pr: 100, stalledSessions: 3 });
    expect(plateaus[0].weeksSinceImprovement).toBeGreaterThanOrEqual(3);
    // Le Développé couché progresse à chaque séance : jamais en plateau.
    expect(plateaus.find((p) => p.name === "Développé couché")).toBeUndefined();
  });
});

describe("projectVolumeToRankTier", () => {
  it("projette un volume sur l'échelle à 30 paliers, croissante et bornée", () => {
    expect(projectVolumeToRankTier(0)).toEqual({ tierIndex: 0, masteryPercent: 0 });
    expect(projectVolumeToRankTier(-5)).toEqual({ tierIndex: 0, masteryPercent: 0 });
    const small = projectVolumeToRankTier(1000); // 10^3 → bas du tier 0
    expect(small.tierIndex).toBe(0);
    const mid = projectVolumeToRankTier(1_000_000); // 10^6 → ~tier 20 (Olympien I)
    expect(mid.tierIndex).toBe(20);
    const huge = projectVolumeToRankTier(1e12);
    expect(huge.tierIndex).toBe(29);
    expect(huge.masteryPercent).toBe(100);
    // Monotonie
    expect(projectVolumeToRankTier(50_000).tierIndex).toBeGreaterThanOrEqual(
      projectVolumeToRankTier(5_000).tierIndex,
    );
    expect(mid.masteryPercent).toBeGreaterThanOrEqual(0);
    expect(mid.masteryPercent).toBeLessThanOrEqual(100);
  });
});
