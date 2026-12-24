import { describe, expect, it } from "vitest";
import {
  computeFatMass,
  computeLeanMass,
  getBodyFatConfidence,
  describeBodyFatProvenance,
  isKnownBodyFatMethod,
  isValidBodyFatPercent,
  resolveBodyFatMethod,
  BODY_FAT_METHOD_CONFIDENCE,
  BODY_FAT_METHODS,
} from "./bodyComposition";

describe("computeFatMass / computeLeanMass — calculs de base (§40 du brief)", () => {
  it("80 kg / 20% → 16 kg de masse grasse, 64 kg de masse maigre", () => {
    expect(computeFatMass(80, 20)).toBe(16);
    expect(computeLeanMass(80, 20)).toBe(64);
  });

  it("gère les décimales", () => {
    expect(computeFatMass(73.4, 18.7)).toBeCloseTo(13.73, 1);
    expect(computeLeanMass(73.4, 18.7)).toBeCloseTo(59.67, 1);
  });

  it("poids faible", () => {
    expect(computeFatMass(45, 22)).toBeCloseTo(9.9, 1);
  });

  it("poids élevé", () => {
    expect(computeFatMass(180, 30)).toBe(54);
  });

  it("Body Fat faible (valide, borne basse)", () => {
    expect(computeFatMass(90, 5)).toBe(4.5);
  });

  it("Body Fat élevé valide", () => {
    expect(computeFatMass(90, 45)).toBe(40.5);
  });

  it("valeurs invalides → null, jamais fabriqué", () => {
    expect(computeFatMass(null, 20)).toBeNull();
    expect(computeFatMass(80, null)).toBeNull();
    expect(computeFatMass(0, 20)).toBeNull();
    expect(computeFatMass(-80, 20)).toBeNull();
    expect(computeFatMass(80, -5)).toBeNull();
    expect(computeFatMass(80, 150)).toBeNull(); // hors bornes 1-70
  });

  it("NaN/Infinity → null", () => {
    expect(computeFatMass(NaN, 20)).toBeNull();
    expect(computeFatMass(80, NaN)).toBeNull();
    expect(computeFatMass(Infinity, 20)).toBeNull();
    expect(computeFatMass(80, Infinity)).toBeNull();
    expect(computeLeanMass(NaN, 20)).toBeNull();
  });

  it("leanMass jamais négative pour des entrées plausibles", () => {
    expect(computeLeanMass(70, 65)!).toBeGreaterThan(0);
  });
});

describe("isValidBodyFatPercent", () => {
  it("bornes 1-70 (synchronisées avec le CHECK DB)", () => {
    expect(isValidBodyFatPercent(1)).toBe(true);
    expect(isValidBodyFatPercent(70)).toBe(true);
    expect(isValidBodyFatPercent(0.5)).toBe(false);
    expect(isValidBodyFatPercent(70.5)).toBe(false);
    expect(isValidBodyFatPercent(-5)).toBe(false);
    expect(isValidBodyFatPercent(150)).toBe(false);
    expect(isValidBodyFatPercent(NaN)).toBe(false);
    expect(isValidBodyFatPercent(Infinity)).toBe(false);
    expect(isValidBodyFatPercent(null)).toBe(false);
  });
});

describe("mapping confiance centralisé (§43 du brief)", () => {
  it("aucun pourcentage inventé — uniquement high/medium/low", () => {
    for (const level of Object.values(BODY_FAT_METHOD_CONFIDENCE)) {
      expect(["high", "medium", "low"]).toContain(level);
    }
  });

  it("dexa → high", () => {
    expect(getBodyFatConfidence("dexa")).toBe("high");
  });

  it("manual → low (provenance réelle inconnue de Cortex)", () => {
    expect(getBodyFatConfidence("manual")).toBe("low");
  });

  it("bioimpedance et measurements → medium", () => {
    expect(getBodyFatConfidence("bioimpedance")).toBe("medium");
    expect(getBodyFatConfidence("measurements")).toBe("medium");
  });

  it("photo_estimate → low", () => {
    expect(getBodyFatConfidence("photo_estimate")).toBe("low");
  });

  it("méthode inconnue (null/undefined) → low, jamais devinée à la hausse", () => {
    expect(getBodyFatConfidence(null)).toBe("low");
    expect(getBodyFatConfidence(undefined)).toBe("low");
  });

  it("toutes les méthodes supportées ont une confiance mappée (§42)", () => {
    for (const m of BODY_FAT_METHODS) {
      expect(BODY_FAT_METHOD_CONFIDENCE[m]).toBeDefined();
    }
  });
});

describe("isKnownBodyFatMethod", () => {
  it("valide chaque méthode supportée", () => {
    for (const m of BODY_FAT_METHODS) {
      expect(isKnownBodyFatMethod(m)).toBe(true);
    }
  });
  it("rejette une chaîne inconnue", () => {
    expect(isKnownBodyFatMethod("caliper")).toBe(false);
    expect(isKnownBodyFatMethod(null)).toBe(false);
    expect(isKnownBodyFatMethod(undefined)).toBe(false);
  });
});

describe("resolveBodyFatMethod (Phase 10 §1)", () => {
  it("aucune valeur Body Fat saisie → method reste null", () => {
    expect(resolveBodyFatMethod(null, false)).toBeNull();
    expect(resolveBodyFatMethod("dexa", false)).toBeNull();
  });
  it("Body Fat saisi + méthode choisie → méthode conservée telle quelle", () => {
    expect(resolveBodyFatMethod("dexa", true)).toBe("dexa");
    expect(resolveBodyFatMethod("bioimpedance", true)).toBe("bioimpedance");
  });
  it("Body Fat saisi SANS méthode choisie → fallback 'manual', jamais null ni une méthode précise inventée", () => {
    expect(resolveBodyFatMethod(null, true)).toBe("manual");
  });
});

describe("describeBodyFatProvenance (Phase 10 — correctif de clôture §3)", () => {
  it("aucun document source lié → provenance 'direct_entry'", () => {
    expect(describeBodyFatProvenance(false)).toBe("direct_entry");
  });
  it("document source lié → provenance 'imported_document', jamais une marque/appareil inventé", () => {
    expect(describeBodyFatProvenance(true)).toBe("imported_document");
  });
  it("la provenance reste indépendante de la méthode/confiance (Phase 6A inchangée)", () => {
    // Une méthode "manual" peut avoir n'importe quelle provenance sans que
    // la confiance associée (toujours "low" pour manual) ne change.
    expect(getBodyFatConfidence("manual")).toBe("low");
    expect(describeBodyFatProvenance(true)).toBe("imported_document");
    expect(describeBodyFatProvenance(false)).toBe("direct_entry");
  });
});
