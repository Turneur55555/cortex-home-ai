import { describe, expect, it } from "vitest";
import { curveFacts, curveOf, curvesFor } from "./exerciseCurves";
import { heldFor } from "./timedSets";

const session = (date: string, ...sets: Parameters<typeof curvesFor>[1][number]["sets"]) => ({
  date,
  sets,
});

describe("les courbes d'un exercice", () => {
  it("chacun les siennes", () => {
    const loaded = [session("2026-12-01", { reps: 10, weight: 80 })];
    expect(curvesFor("load", loaded)).toEqual(["load", "volume", "oneRM"]);
    expect(curvesFor("load", [session("2026-12-01", { ...heldFor(60), weight: 24 })])).toEqual([
      "load",
      "time",
    ]);
    expect(curvesFor("reps", [])).toEqual(["reps"]);
  });

  it("une valeur par séance ; une séance sans charge notée n'a pas de point", () => {
    const sessions = [
      session("2026-12-01", { reps: 10, weight: 80 }, { reps: 10, weight: 75 }),
      session("2026-12-08", { reps: 10, weight: null }),
    ];
    expect(curveOf("load", sessions)).toEqual([{ date: "2026-12-01", value: 80 }]);
    expect(curveOf("volume", sessions)).toEqual([{ date: "2026-12-01", value: 1.55 }]);
  });

  it("la moyenne du mois et le chemin parcouru", () => {
    const points = [
      { date: "2026-06-20", value: 70 },
      { date: "2026-12-10", value: 80 },
      { date: "2026-12-28", value: 84 },
    ];
    expect(curveFacts(points, "2026-12-30")).toEqual({ average: 82, change: 20 });
    expect(curveFacts(points.slice(0, 1), "2026-12-30")).toEqual({ average: null, change: null });
  });
});
