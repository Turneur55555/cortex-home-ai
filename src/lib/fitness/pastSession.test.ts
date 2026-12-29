import { describe, expect, it } from "vitest";
import { buildCourseMetadata, COURSES } from "./courses";
import { pastSessionBlocks, pastSessionFacts } from "./pastSession";

const block = (label: string, ...values: string[]) => ({
  label,
  stats: [
    ...values.map((value, i) => ({ label: `Mesure ${i}`, value })),
    { label: "Statut", value: "Réalisé" },
  ],
});

describe("pastSessionFacts", () => {
  it("un cours de Lagree : activité, intensité, dépense estimée", () => {
    expect(pastSessionFacts(buildCourseMetadata(COURSES.lagree))).toEqual([
      { label: "Activité", value: "Pilates Lagree" },
      { label: "Intensité", value: "Modérée à élevée" },
      { label: "Dépense estimée", value: "300 kcal" },
    ]);
  });

  it("ne remplace jamais une valeur absente par un défaut", () => {
    for (const metadata of [
      undefined,
      null,
      {},
      "texte",
      { activity: "  ", caloriesEstimate: 0 },
    ]) {
      expect(pastSessionFacts(metadata)).toEqual([]);
    }
  });
});

describe("pastSessionBlocks", () => {
  it("regroupe les passages d'un même poste, dans l'ordre, sans le statut", () => {
    const segments = [
      block("Farmer Carry", "40 m", "24 kg"),
      block("Rameur", "500 m"),
      block("Farmer Carry", "30 m", "24 kg"),
    ];
    expect(pastSessionBlocks({ segments })).toEqual([
      { label: "Farmer Carry", times: 2, lines: ["40 m, 24 kg", "30 m, 24 kg"] },
      { label: "Rameur", times: 1, lines: ["500 m"] },
    ]);
  });

  it("un passage fait mais jamais décrit compte, sans ligne vide", () => {
    expect(pastSessionBlocks({ segments: [block("Sled Push"), { label: "Sled Push" }] })).toEqual([
      { label: "Sled Push", times: 2, lines: [] },
    ]);
  });

  it("des métadonnées inattendues ne plantent pas", () => {
    for (const metadata of [undefined, {}, { segments: "x" }, { segments: [null, {}, 3] }]) {
      expect(pastSessionBlocks(metadata)).toEqual([]);
    }
  });
});
