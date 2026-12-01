import { describe, expect, it } from "vitest";
import {
  buildPickPrompt,
  normalizeFoodName,
  parsePicks,
  searchWords,
  type CatalogCandidate,
} from "./catalog-grounding.ts";

const cand = (id: string, name: string, kcal: number): CatalogCandidate => ({
  food_id: id,
  name,
  normalized_name: normalizeFoodName(name),
  kcal100: kcal,
  proteins100: 1,
  carbs100: 2,
  fats100: 3,
});

const PATATES = [cand("a", "Patate douce, crue", 81.2), cand("b", "Patate douce, cuite", 79.1)];

describe("searchWords", () => {
  it("garde les mots qui identifient l'aliment, sans état ni article", () => {
    expect(searchWords("Patate douce cuite")).toEqual(["patate", "douce"]);
    expect(searchWords("Huile de cuisson absorbée (aubergine)")).toEqual(["huile", "cuisson"]);
    expect(searchWords("Œuf entier")).toEqual(["oeuf", "entier"]);
    expect(searchWords("de la")).toEqual([]);
  });
});

describe("buildPickPrompt", () => {
  it("numérote les candidats de chaque aliment", () => {
    const prompt = buildPickPrompt([{ name: "Patate douce" }, { name: "Boulette" }], [PATATES, []]);
    expect(prompt).toContain("Aliment 0: « Patate douce »");
    expect(prompt).toContain("2. Patate douce, cuite (79 kcal/100 g)");
    expect(prompt).toContain("(aucun candidat)");
  });
});

describe("parsePicks — l'IA ne peut choisir qu'un candidat fourni", () => {
  it("retient le candidat choisi, sans son nom normalisé", () => {
    const out = parsePicks({ picks: [{ item: 0, choice: 2 }] }, [PATATES]);
    expect(out[0]).toEqual({
      food_id: "b",
      name: "Patate douce, cuite",
      kcal100: 79.1,
      proteins100: 1,
      carbs100: 2,
      fats100: 3,
    });
  });

  it("0, un numéro hors liste ou une réponse illisible : aucune correspondance", () => {
    expect(parsePicks({ picks: [{ item: 0, choice: 0 }] }, [PATATES])).toEqual([null]);
    expect(parsePicks({ picks: [{ item: 0, choice: 7 }] }, [PATATES])).toEqual([null]);
    expect(parsePicks({ picks: [{ item: 3, choice: 1 }] }, [PATATES])).toEqual([null]);
    expect(parsePicks("n'importe quoi", [PATATES])).toEqual([null]);
  });
});
