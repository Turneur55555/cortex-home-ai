import { describe, expect, it } from "vitest";
import { exerciseCandidates } from "./exerciseCandidates";

const row = (name: string, category: string, equipment: string | null = null) => ({
  name,
  category,
  config: { equipment },
});

describe("exerciseCandidates — les exercices que l'IA peut reconnaître", () => {
  it("le catalogue coupé à 300 n'oublie plus le dos, les épaules, les jambes ni les pectoraux", () => {
    // L'ordre réel : par groupe, dans l'ordre alphabétique, dataset importé compris.
    const catalog = ["Abdominaux", "Avant-bras", "Biceps", "Dos", "Épaules", "Jambes", "Pectoraux"]
      .map((group) => [
        ...Array.from({ length: 200 }, (_, i) => row(`${group} variante ${i}`, group, "cable")),
        ...Array.from({ length: 20 }, (_, i) => row(`${group} ${i}`, group)),
      ])
      .flat();
    const candidates = exerciseCandidates(catalog, []);
    expect(new Set(candidates.map((c) => c.group)).size).toBe(7);
    expect(candidates).toHaveLength(140);
  });

  it("ce que fait le joueur passe devant, une seule fois, avec le nom de sa séance", () => {
    const catalog = [row("Curl haltères", "Biceps"), row("Face pull câble", "Dos")];
    expect(exerciseCandidates(catalog, ["FACE PULL câble", "Tirage du club"])).toEqual([
      { name: "FACE PULL câble", group: "Dos" },
      { name: "Tirage du club", group: "Mes exercices" },
      { name: "Curl haltères", group: "Biceps" },
    ]);
  });

  it("un exercice du dataset qu'il pratique compte aussi ; jamais plus de 300 en tout", () => {
    const catalog = [
      row("Cable row", "Dos", "cable"),
      ...Array.from({ length: 400 }, (_, i) => row(`Exercice ${i}`, "Dos")),
    ];
    const candidates = exerciseCandidates(catalog, ["Cable row"]);
    expect(candidates[0]).toEqual({ name: "Cable row", group: "Dos" });
    expect(candidates).toHaveLength(300);
  });
});
