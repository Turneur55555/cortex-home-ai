import { describe, expect, it } from "vitest";
import {
  conflictingTargetWeight,
  latestBodyFat,
  parseWeightKg,
  silenceDays,
  splitAtGaps,
  weighIns,
  weightAtBodyFat,
} from "./weightLog";

describe("parseWeightKg", () => {
  it("virgule ou point ; hors bornes ou illisible : rien", () => {
    expect(parseWeightKg("71,7")).toBe(71.7);
    expect(parseWeightKg(" 71.74 ")).toBe(71.7);
    for (const bad of ["", "abc", "7", "717", "71,7,1"]) expect(parseWeightKg(bad)).toBeNull();
  });
});

describe("weighIns", () => {
  it("une pesée par jour, la dernière saisie gagne, de la plus ancienne à la plus récente", () => {
    const rows = [
      { date: "2026-11-05", weight: 71.7, created_at: "2026-11-05T09:00:00Z" },
      { date: "2026-11-04", weight: 72, created_at: "2026-11-05T08:00:00Z" },
      { date: "2026-11-04", weight: 71.5, created_at: "2026-11-05T08:30:00Z" },
      { date: "2026-11-03", weight: null, created_at: null },
      { date: "2025-12-01", weight: 90, created_at: null },
    ];
    expect(weighIns(rows, "2026-02-01")).toEqual([
      { date: "2026-11-04", weightKg: 71.5 },
      { date: "2026-11-05", weightKg: 71.7 },
    ]);
  });

  it("un long silence coupe la courbe et se compte", () => {
    const points = [
      { date: "2026-08-10", weightKg: 69 },
      { date: "2026-08-11", weightKg: 68.7 },
      { date: "2026-11-05", weightKg: 71.7 },
    ];
    expect(splitAtGaps(points).map((part) => part.length)).toEqual([2, 1]);
    expect(silenceDays(points, "2026-12-25")).toBe(50);
    expect(silenceDays(points, "2026-11-10")).toBeNull();
  });
});

describe("objectif contradictoire", () => {
  const measure = latestBodyFat(
    [
      { date: "2026-11-05", weight: 71.7, body_fat: 17 },
      { date: "2026-08-05", weight: 70.3, body_fat: 23 },
    ],
    "2026-12-25",
  );
  const check = (targetWeightKg: number) =>
    conflictingTargetWeight({
      targetWeightKg,
      targetBodyFatPercent: 12,
      projectedWeightKg: weightAtBodyFat(measure, 12),
    });

  it("60 kg et 12 % ne vont pas ensemble : 12 % correspond à 67,5 kg", () => {
    expect(check(60)).toBe(67.5);
  });
  it("une fois 67,5 kg choisi, plus rien à signaler", () => {
    expect(check(67.5)).toBeNull();
  });
  it("une masse grasse trop ancienne ne permet pas de conclure", () => {
    expect(
      latestBodyFat([{ date: "2026-08-05", weight: 70, body_fat: 23 }], "2026-12-25"),
    ).toBeNull();
    expect(weightAtBodyFat(null, 12)).toBeNull();
  });
});
