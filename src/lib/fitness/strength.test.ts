import { describe, expect, it } from "vitest";
import { estimate1RM, formatTonnage, workoutTonnage } from "./strength";

describe("estimate1RM", () => {
  it("returns weight unchanged for a single rep", () => {
    expect(estimate1RM(100, 1)).toBe(100);
  });

  it("returns null for invalid inputs", () => {
    expect(estimate1RM(null, 5)).toBeNull();
    expect(estimate1RM(100, 0)).toBeNull();
  });
});

describe("workoutTonnage", () => {
  const set = (reps: number | null, weight: number | string | null, completed = true) => ({
    reps,
    weight,
    completed,
  });

  it("additionne charge × répétitions des séries faites, détaillées ou notées en résumé", () => {
    expect(
      workoutTonnage([
        { exercise_sets: [set(10, 60), set(8, "62.5"), set(6, 65, false)] },
        { sets: 4, reps: 10, weight: 50 },
      ]),
    ).toBe(600 + 500 + 2000);
  });

  it("le poids du corps et une charge pas notée ne pèsent rien", () => {
    expect(workoutTonnage([{ exercise_sets: [set(12, 0), set(10, null)] }])).toBe(0);
    expect(workoutTonnage([{ sets: 1, reps: 8, weight: null }])).toBe(0);
    expect(workoutTonnage([])).toBe(0);
  });
});

describe("formatTonnage — virgule décimale française", () => {
  it.each([
    [6300, "6,3 t"],
    [1000, "1,0 t"],
    [58500, "58,5 t"],
    [18420, "18,4 t"],
    [999, "999 kg"],
    [0, "0 kg"],
    [412.4, "412 kg"],
  ])("%s kg → %s", (kg, expected) => {
    expect(formatTonnage(kg).replace(/\u00a0|\u202f/g, " ")).toBe(expected);
  });

  it("jamais de point décimal dans une interface en français", () => {
    expect(formatTonnage(6300)).not.toContain(".");
  });
});
