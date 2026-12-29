import { describe, expect, it } from "vitest";
import {
  conflictingTargetWeight,
  formatSignedKg,
  formatWeightKg,
  latestBodyFat,
  measureSeries,
  parseWeightKg,
  silenceDays,
  smoothWeighIns,
  splitAtGaps,
  weighIns,
  weightAtBodyFat,
} from "./weightLog";

describe("formats", () => {
  it("formatSignedKg : virgule, vrai signe moins, jamais « -0 »", () => {
    expect(formatSignedKg(-4.2)).toBe("−4,2");
    expect(formatSignedKg(1.5)).toBe("+1,5");
    expect(formatSignedKg(0)).toBe("0");
    expect(formatSignedKg(-0.04)).toBe("0");
    expect(formatSignedKg(-6)).toBe("−6");
  });

  it("formatWeightKg : virgule décimale", () => {
    expect(formatWeightKg(78.4)).toBe("78,4");
    expect(formatWeightKg(80)).toBe("80");
  });
});

describe("parseWeightKg", () => {
  it("virgule ou point ; hors bornes ou illisible : rien", () => {
    expect(parseWeightKg("71,7")).toBe(71.7);
    expect(parseWeightKg(" 71.74 ")).toBe(71.7);
    for (const bad of ["", "abc", "7", "717", "71,7,1"]) expect(parseWeightKg(bad)).toBeNull();
  });
});

describe("measureSeries", () => {
  it("n'importe quelle mesure : une valeur par jour, la dernière saisie gagne", () => {
    const rows = [
      { date: "2027-02-02", waist: 90, created_at: "2027-02-02T08:00:00Z" },
      { date: "2027-02-02", waist: 89.5, created_at: "2027-02-02T09:00:00Z" },
      { date: "2027-02-01", waist: 91, created_at: null },
      { date: "2027-02-03", waist: null, created_at: null },
    ];
    expect(measureSeries(rows, "waist")).toEqual([
      { date: "2027-02-01", value: 91 },
      { date: "2027-02-02", value: 89.5 },
    ]);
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

  it("treize jours relient deux pesées, quatorze les séparent", () => {
    const from = { date: "2026-03-01", weightKg: 80 };
    const parts = (date: string) => splitAtGaps([from, { date, weightKg: 81 }]).length;
    expect(parts("2026-03-14")).toBe(1);
    expect(parts("2026-03-15")).toBe(2);
  });
});

describe("smoothWeighIns", () => {
  it("une pesée isolée ne fait pas la tendance", () => {
    const points = [
      { date: "2026-03-02", weightKg: 80 },
      { date: "2026-03-03", weightKg: 80.2 },
      { date: "2026-03-05", weightKg: 81.4 },
    ];
    expect(smoothWeighIns(points).map((point) => point.weightKg)).toEqual([80, 80.1, 80.5]);
  });

  it("au-delà de 7 jours, une pesée ne compte plus", () => {
    const points = [
      { date: "2026-03-02", weightKg: 80 },
      { date: "2026-03-08", weightKg: 82 },
      { date: "2026-03-09", weightKg: 84 },
    ];
    expect(smoothWeighIns(points).map((point) => point.weightKg)).toEqual([80, 81, 83]);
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
