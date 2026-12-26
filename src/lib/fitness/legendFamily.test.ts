import { describe, expect, it } from "vitest";
import { computeLegendFamilies, legendFamilyOf } from "@/lib/fitness/chronicles";

const workout = (id: string, ...exercises: [name: string, weight: number][]) => ({
  id,
  date: "2026-12-24",
  name: "Dos",
  exercises: exercises.map(([name, weight], i) => ({
    id: `${id}-${i}`,
    name,
    sets: 1,
    reps: 10,
    weight,
  })),
});

describe("Les Légendes — une série ne compte qu'une fois", () => {
  it("chaque exercice va à son muscle principal", () => {
    expect(legendFamilyOf("Tirage vertical poignée serrée")).toBe("dos");
    expect(legendFamilyOf("Chest press")).toBe("pecs");
    expect(legendFamilyOf("Shoulder press")).toBe("epaules");
    expect(legendFamilyOf("Bayesian Curl")).toBe("bras");
    expect(legendFamilyOf("Romanian deadlift")).toBe("jambes");
    expect(legendFamilyOf("Deadlift")).toBe("dos");
    expect(legendFamilyOf("reverse butterfly")).toBe("epaules");
    expect(legendFamilyOf("Rotation externe haltère")).toBe("epaules");
    expect(legendFamilyOf("Extension     des triceps à la poulie haute, dos à la poulie")).toBe(
      "bras",
    );
    expect(legendFamilyOf("Mouvement inventé", ["quadriceps"])).toBe("jambes");
    expect(legendFamilyOf("Mouvement inventé")).toBeUndefined();
  });

  it("la somme des familles est le tonnage soulevé, pas davantage", () => {
    const families = computeLegendFamilies([
      workout("a", ["Tirage vertical poignée serrée", 70], ["Bayesian Curl", 10]),
      workout("b", ["Chest press", 60]),
    ]);
    expect(families.reduce((total, f) => total + f.volume, 0)).toBe(1400);
    expect(families.find((f) => f.id === "bras")).toMatchObject({ volume: 100, sets: 1 });
  });
});
