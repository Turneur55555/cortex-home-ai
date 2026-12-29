import { describe, expect, it } from "vitest";
import { MEASURES, OTHER_SIDE, parseMeasureOf } from "./bodyMeasures";
import { CHECK_IN_FIELDS, checkInRow, fatFromTape, lastKnownMeasures } from "./checkIn";

const man = { heightCm: 180, sex: "homme" as const };

describe("parseMeasureOf — ce que la base accepterait", () => {
  it("lit une virgule, refuse ce qui est hors bornes", () => {
    expect(parseMeasureOf("waist", "88,6")).toBe(88.6);
    expect(parseMeasureOf("waist", "988")).toBeNull();
    expect(parseMeasureOf("body_fat", "0,4")).toBeNull();
    expect(parseMeasureOf("neck", "")).toBeNull();
  });

  it("chaque mesure du point a une consigne, et les membres vont par deux", () => {
    for (const field of CHECK_IN_FIELDS) expect(MEASURES[field].hint).not.toBe("");
    for (const [side, other] of Object.entries(OTHER_SIDE)) {
      expect(OTHER_SIDE[other]).toBe(side);
    }
  });
});

describe("lastKnownMeasures", () => {
  it("la dernière valeur de chaque mesure, même d'un autre jour ; rien pour les autres", () => {
    const last = lastKnownMeasures(
      [
        { date: "2027-01-10", waist: 92, neck: 38 },
        { date: "2027-02-10", waist: 90, neck: null },
      ],
      ["waist", "neck", "hips"],
    );
    expect(last.get("waist")).toEqual({ date: "2027-02-10", value: 90 });
    expect(last.get("neck")).toEqual({ date: "2027-01-10", value: 38 });
    expect(last.has("hips")).toBe(false);
  });
});

describe("fatFromTape", () => {
  it("taille et cou suffisent à un homme, il faut les hanches à une femme", () => {
    expect(fatFromTape({ waist: 90, neck: 40 }, man)).toBe(18.4);
    const woman = { heightCm: 168, sex: "femme" as const };
    expect(fatFromTape({ waist: 72, neck: 33 }, woman)).toBeNull();
    expect(fatFromTape({ waist: 72, neck: 33, hips: 98 }, woman)).toBeGreaterThan(20);
  });

  it("rien sans la taille debout, le sexe ou l'un des deux tours", () => {
    expect(fatFromTape({ waist: 90 }, man)).toBeNull();
    expect(fatFromTape({ waist: 90, neck: 40 }, { ...man, heightCm: null })).toBeNull();
    expect(fatFromTape({ waist: 90, neck: 40 }, { ...man, sex: null })).toBeNull();
  });
});

describe("checkInRow — une seule ligne", () => {
  it("la masse grasse du mètre dit sa formule, sa taille et son sexe", () => {
    expect(checkInRow("2027-03-01", { weight: 82, waist: 90, neck: 40 }, man)).toEqual({
      date: "2027-03-01",
      weight: 82,
      waist: 90,
      neck: 40,
      body_fat: fatFromTape({ waist: 90, neck: 40 }, man),
      body_fat_method: "measurements",
      body_fat_formula: "navy_v1",
      body_fat_height_cm: 180,
      body_fat_sex: "homme",
    });
  });

  it("celle de la balance l'emporte, sans formule", () => {
    const row = checkInRow("2027-03-01", { waist: 90, neck: 40, body_fat: 19.5 }, man);
    expect(row).toMatchObject({ body_fat: 19.5, body_fat_method: "bioimpedance" });
    expect(row).not.toHaveProperty("body_fat_formula");
  });

  it("une mesure passée n'écrit rien", () => {
    expect(checkInRow("2027-03-01", { weight: 82 }, man)).toEqual({
      date: "2027-03-01",
      weight: 82,
    });
  });
});
