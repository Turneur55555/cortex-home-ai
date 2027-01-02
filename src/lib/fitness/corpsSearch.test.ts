import { describe, expect, it } from "vitest";
import { corpsSearchSchema, doorOfLegacyTab } from "./corpsSearch";

describe("corpsSearchSchema — `?ouvre=`", () => {
  it("accepte chaque porte de Corps", () => {
    for (const ouvre of ["poids", "point", "objectif", "mesures", "scans", "complements"]) {
      expect(corpsSearchSchema.parse({ ouvre }).ouvre).toBe(ouvre);
    }
  });

  it("valeur inconnue ou absente : la page, sans rien ouvrir", () => {
    expect(corpsSearchSchema.parse({ ouvre: "n-importe-quoi" }).ouvre).toBeUndefined();
    expect(corpsSearchSchema.parse({ ouvre: 3 }).ouvre).toBeUndefined();
    expect(corpsSearchSchema.parse({})).toEqual({});
  });
});

describe("doorOfLegacyTab — les anciens onglets", () => {
  it("Objectif et Santé mènent à leur feuille, Mesures à la page", () => {
    expect(doorOfLegacyTab("objectif")).toBe("objectif");
    expect(doorOfLegacyTab("sante")).toBe("objectif");
    expect(doorOfLegacyTab("mesures")).toBeUndefined();
  });
});
