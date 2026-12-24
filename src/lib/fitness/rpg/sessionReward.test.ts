import { describe, it, expect } from "vitest";
import { totalSessionXp, buildXpBreakdown } from "./sessionReward";

describe("sessionReward — total & détail", () => {
  it("totalSessionXp somme les montants positifs", () => {
    expect(
      totalSessionXp([
        { source: "workout_muscu", amount: 100 },
        { source: "pr_muscu", amount: 50 },
        { source: "streak", amount: 15 },
      ]),
    ).toBe(165);
  });

  it("ignore les montants nuls/négatifs", () => {
    expect(
      totalSessionXp([
        { source: "workout_muscu", amount: 100 },
        { source: "x", amount: 0 },
        { source: "y", amount: -10 },
      ]),
    ).toBe(100);
  });

  it("buildXpBreakdown ordonne selon la hiérarchie muscu-primaire", () => {
    const lines = buildXpBreakdown([
      { source: "streak", amount: 15 },
      { source: "workout_muscu", amount: 100 },
      { source: "pr_muscu", amount: 50 },
    ]);
    expect(lines.map((l) => l.source)).toEqual(["workout_muscu", "pr_muscu", "streak"]);
    expect(lines[0].label).toBe("Séance de musculation");
  });

  it("agrège les events d'une même source", () => {
    const lines = buildXpBreakdown([
      { source: "workout_support", amount: 25 },
      { source: "workout_support", amount: 25 },
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0].amount).toBe(50);
  });

  it("source inconnue → repli neutre, placé en dernier", () => {
    const lines = buildXpBreakdown([
      { source: "mystere", amount: 5 },
      { source: "workout_muscu", amount: 100 },
    ]);
    expect(lines[0].source).toBe("workout_muscu");
    expect(lines[1].label).toBe("Bonus");
  });

  it("liste vide → total 0, détail vide", () => {
    expect(totalSessionXp([])).toBe(0);
    expect(buildXpBreakdown([])).toEqual([]);
  });
});
