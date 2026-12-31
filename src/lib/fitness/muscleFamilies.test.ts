import { describe, expect, it } from "vitest";
import { computeFamilyWork, familyOfExercise } from "@/lib/fitness/chronicles";
import { playerGroupFor } from "@/lib/fitness/rpg/playerCard";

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

describe("familles musculaires : une série ne compte qu'une fois", () => {
  it("chaque exercice va à son muscle principal", () => {
    expect(familyOfExercise("Tirage vertical poignée serrée")).toBe("dos");
    expect(familyOfExercise("Chest press")).toBe("pecs");
    expect(familyOfExercise("Shoulder press")).toBe("epaules");
    expect(familyOfExercise("Bayesian Curl")).toBe("bras");
    expect(familyOfExercise("Romanian deadlift")).toBe("jambes");
    expect(familyOfExercise("Deadlift")).toBe("dos");
    expect(familyOfExercise("reverse butterfly")).toBe("epaules");
    expect(familyOfExercise("Rotation externe haltère")).toBe("epaules");
    expect(familyOfExercise("Extension     des triceps à la poulie haute, dos à la poulie")).toBe(
      "bras",
    );
    expect(familyOfExercise("Mouvement inventé", ["quadriceps"])).toBe("jambes");
    expect(familyOfExercise("Mouvement inventé")).toBeUndefined();
  });

  it.each([
    // 31/12/2026 : les dips comptaient pour les bras dans les Chroniques, pour les pecs sur la carte.
    ["Dips", "Pectoraux", "pecs", "pec"],
    ["Dips lestés", null, "pecs", "pec"],
    ["Banc dips triceps", null, "bras", "bras"],
    ["Haltère incliné y raise", "Épaules", "epaules", "epaules"],
    ["Développé incliné haltères", null, "pecs", "pec"],
  ])("« %s » : même famille dans les Chroniques et sur la carte", (name, rayon, family, group) => {
    expect(familyOfExercise(name)).toBe(family);
    expect(playerGroupFor(name, rayon)).toBe(group);
  });

  it("la somme des familles est le tonnage soulevé, pas davantage", () => {
    const families = computeFamilyWork([
      workout("a", ["Tirage vertical poignée serrée", 70], ["Bayesian Curl", 10]),
      workout("b", ["Chest press", 60]),
    ]);
    expect(families.reduce((total, f) => total + f.volume, 0)).toBe(1400);
    expect(families.find((f) => f.id === "bras")).toMatchObject({ volume: 100, sets: 1 });
  });

  it("les six familles sont toujours là, dans le même ordre, même jamais entraînées", () => {
    expect(computeFamilyWork([]).map((f) => [f.name, f.volume, f.sets])).toEqual([
      ["Dos", 0, 0],
      ["Pecs", 0, 0],
      ["Épaules", 0, 0],
      ["Bras", 0, 0],
      ["Jambes", 0, 0],
      ["Abdos", 0, 0],
    ]);
  });
});
