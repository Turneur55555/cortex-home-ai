import { describe, expect, it } from "vitest";
import { exerciseCandidates } from "./exerciseCandidates";
import { EXERCISE_CATALOG } from "./exerciseCatalog";
import { catalogGroupOf } from "./muscleMapping";

const row = (name: string, category: string | null, equipment: string | null = null) => ({
  name,
  category,
  config: { equipment },
});

describe("exerciseCandidates — les exercices que l'IA peut reconnaître", () => {
  it("le catalogue coupé à 300 n'oublie ni les classiques ni les machines", () => {
    // L'ordre réel : par groupe, dans l'ordre alphabétique. Les classiques et les machines sont loin.
    const catalog = [
      ...Array.from({ length: 900 }, (_, i) => row(`Abdominaux ${i}`, "Abdominaux", "Ballon")),
      ...Array.from({ length: 60 }, (_, i) => row(`Dos ${i}`, "Dos", "Machine")),
      ...EXERCISE_CATALOG.map((name) => row(name, catalogGroupOf(name), "Barre")),
    ];
    const names = exerciseCandidates(catalog, []).map((c) => c.name);
    expect(names).toHaveLength(300);
    expect(names).toEqual(expect.arrayContaining([...EXERCISE_CATALOG, "Dos 0", "Dos 59"]));
  });

  it("ce que fait le joueur passe devant, une seule fois, avec le nom de sa séance", () => {
    const catalog = [row("Curl haltères", "Biceps"), row("Face pull câble", "Dos")];
    expect(exerciseCandidates(catalog, ["FACE PULL câble", "Tirage du club"])).toEqual([
      { name: "FACE PULL câble", group: "Dos" },
      { name: "Tirage du club", group: "Mes exercices" },
      { name: "Curl haltères", group: "Biceps" },
    ]);
  });

  it("jamais plus de 300 en tout, ce qu'il pratique en tête", () => {
    const catalog = [
      row("Cable row", "Dos", "cable"),
      ...Array.from({ length: 400 }, (_, i) => row(`Exercice ${i}`, "Dos")),
    ];
    const candidates = exerciseCandidates(catalog, ["Cable row"]);
    expect(candidates[0]).toEqual({ name: "Cable row", group: "Dos" });
    expect(candidates).toHaveLength(300);
  });
});
