import { describe, expect, it } from "vitest";
import { doseOf } from "./supplements";

describe("doseOf", () => {
  it("écrit l'unité en minuscules, sauf un sigle", () => {
    expect(doseOf({ dosage: "3", unit: "G" })).toBe("3 g");
    expect(doseOf({ dosage: "2", unit: "Gélules" })).toBe("2 gélules");
    expect(doseOf({ dosage: "1000", unit: "UI" })).toBe("1000 UI");
  });

  it("ce qui manque ne laisse pas de trou", () => {
    expect(doseOf({ dosage: null, unit: "gélule" })).toBe("gélule");
    expect(doseOf({ dosage: "5", unit: null })).toBe("5");
    expect(doseOf({ dosage: null, unit: null })).toBe("");
  });
});
