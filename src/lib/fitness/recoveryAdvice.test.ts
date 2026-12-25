import { describe, it, expect } from "vitest";
import { computeRecovery, type Workout } from "./recovery";
import { worstStatus, selectionRecovery } from "./recoveryAdvice";

const NOW = new Date("2026-05-21T12:00:00Z");

function daysAgo(days: number): string {
  const d = new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

// Pectoraux entraînés il y a 1j (<48h → fatigued), dos il y a 4j (>72h → ready).
const workouts: Workout[] = [
  { date: daysAgo(1), exercises: [{ name: "bench press" }] },
  { date: daysAgo(4), exercises: [{ name: "rowing barre" }] },
];
const map = computeRecovery(workouts, NOW);

describe("worstStatus", () => {
  it("retourne le statut le plus défavorable du groupe", () => {
    // jambes = quadriceps/ischio/fessiers, jamais entraînés → unknown
    expect(worstStatus(["quadriceps", "ischio", "fessiers"], map)).toBe("unknown");
    expect(worstStatus(["pectoraux"], map)).toBe("fatigued");
    expect(worstStatus(["dos"], map)).toBe("ready");
  });
  it("priorise fatigued sur ready dans un groupe mixte", () => {
    expect(worstStatus(["dos", "pectoraux"], map)).toBe("fatigued");
  });
  it("retourne unknown pour un groupe vide", () => {
    expect(worstStatus([], map)).toBe("unknown");
  });
});

describe("selectionRecovery", () => {
  it("liste les muscles fatigués sélectionnés", () => {
    const r = selectionRecovery(["pectoraux", "dos"], map);
    expect(r.fatigued.map((f) => f.label)).toEqual(["Pectoraux"]);
    expect(r.recovering).toEqual([]);
  });
  it("dédoublonne par label", () => {
    const r = selectionRecovery(["pectoraux", "pectoraux"], map);
    expect(r.fatigued).toHaveLength(1);
  });
});
