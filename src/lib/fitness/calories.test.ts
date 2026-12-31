import { describe, expect, it } from "vitest";
import { formatEstimatedKcal, moderateKcal, strengthKcal } from "./calories";

describe("strengthKcal", () => {
  it("une heure de musculation, repos compris : 4 MET nets", () => {
    expect(strengthKcal(60, 22, 70)).toBe(280);
  });

  it("une séance restée ouverte dix heures compte au plus 3 minutes par série", () => {
    expect(strengthKcal(600, 20, 70)).toBe(strengthKcal(60, 20, 70));
  });

  it("vingt séries cochées en une minute : on ne sait pas ce qu'elle a coûté", () => {
    expect(strengthKcal(1, 20, 70)).toBe(0);
    expect(strengthKcal(12, 20, 70)).toBeGreaterThan(0);
  });

  it("sans aucune série, rien", () => {
    expect(strengthKcal(60, 0, 70)).toBe(0);
  });
});

describe("moderateKcal", () => {
  it("un cours compte toute sa durée", () => {
    expect(moderateKcal(60, 70)).toBe(350);
  });

  it("sans poids connu, ou illisible : 70 kg", () => {
    for (const weight of [null, undefined, Number.NaN, 0]) {
      expect(moderateKcal(60, weight)).toBe(350);
    }
  });
});

describe("formatEstimatedKcal", () => {
  it("prefixes the value with ≈ to avoid a false impression of precision", () => {
    expect(formatEstimatedKcal(145)).toBe("≈145");
  });
});
