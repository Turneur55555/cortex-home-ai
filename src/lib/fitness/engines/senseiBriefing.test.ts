import { describe, expect, it } from "vitest";
import { buildSenseiBriefing } from "./senseiBriefing";
import type { MuscleRecovery } from "@/lib/fitness/recovery";
import type { MuscleId } from "@/lib/fitness/muscleMapping";

function recovery(
  id: MuscleId,
  label: string,
  status: MuscleRecovery["status"],
  hoursRemaining: number | null,
): MuscleRecovery {
  return {
    id,
    label,
    status,
    hoursSinceLast: null,
    hoursRemaining,
  };
}

describe("buildSenseiBriefing", () => {
  it("compte les séances des sept derniers jours", () => {
    const daysAgo = (days: number) =>
      new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    const briefing = buildSenseiBriefing({
      workouts: [{ date: daysAgo(1) }, { date: daysAgo(3) }, { date: daysAgo(12) }],
      bestPR: null,
      recoveryMap: new Map(),
    });
    expect(briefing.weeklySessions).toBe(2);
  });

  it("résume la récupération musculaire", () => {
    const map = new Map<MuscleId, MuscleRecovery>([
      ["pectoraux", recovery("pectoraux", "Pectoraux", "fatigued", 30)],
      ["dos", recovery("dos", "Dos", "ready", null)],
      ["quadriceps", recovery("quadriceps", "Quadriceps", "recovering", 10)],
    ]);
    const briefing = buildSenseiBriefing({
      workouts: [],
      bestPR: null,
      recoveryMap: map,
    });
    expect(briefing.recovery.readyCount).toBe(1);
    expect(briefing.recovery.fatiguedCount).toBe(2);
    expect(briefing.recovery.mostFatigued).toEqual(["Pectoraux", "Quadriceps"]);
  });

  it("transporte le meilleur record tel quel", () => {
    const briefing = buildSenseiBriefing({
      workouts: [],
      bestPR: { name: "Développé couché", weight: 100 },
      recoveryMap: new Map(),
    });
    expect(briefing.bestPR).toEqual({ name: "Développé couché", weight: 100 });
  });
});
