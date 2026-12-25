import { describe, it, expect } from "vitest";
import { totalSessionXp, hasRecordXp } from "./sessionReward";

describe("sessionReward — total et record", () => {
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

  it("hasRecordXp ne retient qu'un record réellement récompensé", () => {
    expect(hasRecordXp([{ source: "pr_muscu", amount: 50 }])).toBe(true);
    expect(hasRecordXp([{ source: "pr_muscu", amount: 0 }])).toBe(false);
    expect(hasRecordXp([{ source: "workout_muscu", amount: 100 }])).toBe(false);
  });

  it("liste vide → total 0", () => {
    expect(totalSessionXp([])).toBe(0);
  });
});
