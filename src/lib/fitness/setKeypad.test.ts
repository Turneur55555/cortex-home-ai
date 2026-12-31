import { describe, expect, it } from "vitest";
import { readTyped, showTyped, typedEffort, typeKey, type PadField } from "./setKeypad";

const type = (keys: string, field: PadField) =>
  [...keys].reduce((text, key) => typeKey(text, key, field), "");

describe("le pavé d'une série", () => {
  it("une charge se tape avec sa virgule, une seule fois", () => {
    expect(type("62,5", "weight")).toBe("62,5");
    expect(type("62,,5", "weight")).toBe("62,5");
    expect(readTyped("weight", "62,5")).toBe(62.5);
    expect(readTyped("weight", "0")).toBe(0); // au poids du corps
  });

  it("des répétitions sont entières, et zéro n'en est pas", () => {
    expect(type("1,2", "reps")).toBe("12");
    expect(readTyped("reps", "12")).toBe(12);
    expect(readTyped("reps", "0")).toBeNull();
  });

  it("un temps entre par la droite, comme sur un minuteur", () => {
    expect(showTyped("time", type("130", "time"))).toBe("1:30");
    expect(readTyped("time", "130")).toBe(90);
    expect(typedEffort("time", 90)).toEqual({ reps: 1, duration_seconds: 90 });
    expect(typedEffort("reps", 12)).toEqual({ reps: 12 });
  });

  it("la touche d'effacement retire le dernier chiffre ; rien de tapé n'est pas un nombre", () => {
    expect(type("80⌫5", "weight")).toBe("85");
    for (const field of ["weight", "reps", "time"] as const) {
      expect(readTyped(field, "")).toBeNull();
      expect(type("123456789", field).length).toBeLessThanOrEqual(6);
    }
  });
});
