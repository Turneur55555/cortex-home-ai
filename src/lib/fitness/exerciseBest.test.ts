import { describe, expect, it } from "vitest";
import { bestMarks } from "./exerciseBest";
import { heldFor } from "./timedSets";

const session = (...sets: Parameters<typeof bestMarks>[0][number]["sets"]) => ({ sets });

describe("bestMarks", () => {
  it("la charge la plus lourde et ses répétitions ; le 1RM peut venir d'une autre série", () => {
    const marks = bestMarks([
      session({ reps: 12, weight: 80 }, { reps: 3, weight: 85 }),
      session({ reps: 5, weight: 85 }),
    ]);
    expect(marks).toMatchObject({ weight: 85, reps: 5, seconds: 0 });
    expect(marks.oneRM).toBeGreaterThan(110); // 80 kg × 12
  });

  it("au temps : les secondes tenues à la plus lourde charge, aucun 1RM", () => {
    expect(
      bestMarks([
        session({ ...heldFor(90), weight: 20 }, { ...heldFor(60), weight: 24 }),
        session({ ...heldFor(75), weight: 24 }),
      ]),
    ).toEqual({ weight: 24, reps: 1, oneRM: 0, seconds: 75 });
  });

  it("noté tantôt au temps, tantôt en répétitions : les répétitions font la marque", () => {
    expect(
      bestMarks([session({ ...heldFor(60), weight: 24 }, { reps: 10, weight: 24 })]),
    ).toMatchObject({ reps: 10, seconds: 0 });
  });

  it("au poids du corps : des répétitions, ni charge ni 1RM", () => {
    expect(bestMarks([session({ reps: 10, weight: 0 }, { reps: 8, weight: null })])).toEqual({
      weight: 0,
      reps: 10,
      oneRM: 0,
      seconds: 0,
    });
  });
});
