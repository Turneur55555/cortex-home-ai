import { describe, expect, it } from "vitest";
import { detectSessionRecord, liveBestByExercise } from "./sessionRecord";

const live = (weight: number | null, key = "bench") =>
  new Map([[key, { name: "Développé couché", bestWeight: weight }]]);
const prior = new Map([["bench", 80]]);

describe("liveBestByExercise", () => {
  it("ne compte que les séries cochées, chargées et faites, regroupées par identité", () => {
    const best = liveBestByExercise([
      {
        key: "a",
        name: "A",
        sets: [
          { reps: 8, weight: 60, completed: true },
          { reps: 8, weight: 90, completed: false },
          { reps: 0, weight: 100, completed: true },
        ],
      },
      { key: "a", name: "A bis", sets: [{ reps: 5, weight: 70, completed: true }] },
      { key: "b", name: "B", sets: [{ reps: 12, weight: null, completed: true }] },
    ]);
    expect(best.get("a")).toEqual({ name: "A", bestWeight: 70 });
    expect(best.get("b")?.bestWeight).toBeNull();
  });
});

describe("detectSessionRecord — au plus un record, jamais rejoué", () => {
  it("premier calcul (reprise d'une séance) : rien", () => {
    expect(detectSessionRecord(null, live(100), prior)).toBeNull();
  });

  it("seulement au-delà du record d'avant, et une fois par hausse", () => {
    expect(detectSessionRecord(live(75), live(80), prior)).toBeNull();
    expect(detectSessionRecord(live(80), live(82.5), prior)).toEqual({
      key: "bench",
      name: "Développé couché",
      weight: 82.5,
    });
    expect(detectSessionRecord(live(82.5), live(82.5), prior)).toBeNull();
    expect(detectSessionRecord(live(82.5), live(85), prior)?.weight).toBe(85);
  });

  it("sans record antérieur, ou exercice ajouté en cours de séance : rien", () => {
    expect(detectSessionRecord(live(null), live(50), new Map())).toBeNull();
    expect(detectSessionRecord(new Map(), live(100), prior)).toBeNull();
  });
});
