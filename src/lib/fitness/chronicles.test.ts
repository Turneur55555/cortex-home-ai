import { describe, it, expect } from "vitest";
import {
  computeRecordsBySession,
  countRecords,
  computeLegends,
  computeForgotten,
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

  it("« Première fois » ne se dit qu'une fois, et une charge enfin notée n'est pas un record", () => {
    const curl = (id: string, weight: number | null) => [
      { id, name: "Curl poignet haltères", weight, sets: 3, reps: 15 },
    ];
    // Fait sans charge notée les 7 et 14, chargé à partir du 23.
    const map = computeRecordsBySession([
      w("w1", "2026-12-07", curl("a", null)),
      w("w2", "2026-12-14", curl("b", null)),
      w("w3", "2026-12-23", curl("c", 10)),
      w("w4", "2026-12-24", curl("d", 12)),
    ]);
    expect([...map.values()].map((records) => records.map((r) => [r.weight, r.isNew]))).toEqual([
      [[0, true]],
      [],
      [],
      [[12, false]],
    ]);
    expect(countRecords(HISTORY, "w2")).toBe(1);
    expect(countRecords(HISTORY, "w1")).toBe(0);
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
