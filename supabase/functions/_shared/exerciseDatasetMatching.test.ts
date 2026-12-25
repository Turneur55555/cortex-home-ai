import { describe, expect, it } from "vitest";
import {
  scoreCandidate,
  scoreExercisePair,
  tokenSetSimilarity,
  type ExistingExerciseForMatch,
  type DatasetRecordForMatch,
} from "./exerciseDatasetMatching.ts";

function existing(overrides: Partial<ExistingExerciseForMatch> = {}): ExistingExerciseForMatch {
  return {
    id: "e1",
    name: "Développé couché barre",
    category: "Pectoraux",
    aliases: null,
    ...overrides,
  };
}

function dataset(overrides: Partial<DatasetRecordForMatch> = {}): DatasetRecordForMatch {
  return {
    datasetExerciseId: "d1",
    nameFr: null,
    nameEn: "Barbell Bench Press",
    muscleGroup: "chest",
    secondaryMuscles: [],
    equipment: "barbell",
    category: null,
    ...overrides,
  };
}

describe("tokenSetSimilarity", () => {
  it("vaut 1 pour deux chaînes identiques (accents/casse ignorés)", () => {
    expect(tokenSetSimilarity("Développé couché", "developpe couche")).toBeCloseTo(1);
  });

  it("vaut 0 pour deux chaînes disjointes", () => {
    expect(tokenSetSimilarity("Squat barre", "Curl haltères")).toBe(0);
  });

  it("vaut 0 si l'une des deux chaînes est vide", () => {
    expect(tokenSetSimilarity("", "Squat")).toBe(0);
  });
});

describe("scoreCandidate", () => {
  it("score 1 en cas de nom exact (insensible casse/accents)", () => {
    const result = scoreCandidate(existing(), dataset({ nameFr: "Développé couché barre" }));
    expect(result.score).toBe(1);
    expect(result.reasons[0]).toContain("exact");
  });

  it("score élevé pour un nom partiellement recouvrant + muscle cohérent", () => {
    // Le dataset externe ne traduit que les instructions, pas le nom de
    // l'exercice (voir docs/architecture/exercises-dataset-integration.md,
    // section limites) : ce cas simule donc soit un nom déjà en français côté
    // dataset (`nameFr`, si une future source le fournit), soit un chevauchement
    // de tokens partiel dans la même langue.
    const result = scoreCandidate(
      existing({ name: "Développé couché barre", category: "Pectoraux" }),
      dataset({ nameEn: "developpe couche", muscleGroup: "pectoraux" }),
    );
    expect(result.score).toBeGreaterThan(0.3);
  });

  it("recherche aussi dans les aliases existants", () => {
    const result = scoreCandidate(
      existing({ name: "Tirage vertical poitrine", aliases: ["Lat Pulldown"] }),
      dataset({ nameEn: "Lat Pulldown" }),
    );
    expect(result.score).toBe(1);
  });

  it("utilise la traduction exacte EN->FR pour fusionner un exercice connu sans alias préexistant", () => {
    // "Lat Pulldown" doit retrouver "Tirage vertical" via le dictionnaire de
    // traduction exacte, même si l'exercice existant n'a encore aucun alias.
    const result = scoreCandidate(
      existing({ name: "Tirage vertical", category: "Dos", aliases: null }),
      dataset({ nameEn: "Lat Pulldown", muscleGroup: "back" }),
    );
    expect(result.score).toBe(1);
    expect(result.reasons[0]).toContain("traduction exacte");
  });

  it("muscles secondaires : renforce le score quand l'existant a déjà été enrichi une fois", () => {
    const withoutSecondary = scoreCandidate(
      existing({ name: "Développé couché", category: "Pectoraux" }),
      dataset({
        nameEn: "Chest Press",
        muscleGroup: "chest",
        secondaryMuscles: ["triceps", "shoulders"],
      }),
    );
    const withSecondary = scoreCandidate(
      existing({
        name: "Développé couché",
        category: "Pectoraux",
        config: { secondary_muscles: ["triceps", "épaules"] },
      }),
      dataset({
        nameEn: "Chest Press",
        muscleGroup: "chest",
        secondaryMuscles: ["triceps", "shoulders"],
      }),
    );
    expect(withSecondary.score).toBeGreaterThan(withoutSecondary.score);
  });

  it("équipement : utilise `config.equipment` si présent, sinon déduit du libellé existant", () => {
    const viaHeuristic = scoreCandidate(
      existing({ name: "Développé couché barre", category: "Pectoraux" }),
      dataset({ nameEn: "Chest Press", muscleGroup: "chest", equipment: "barbell" }),
    );
    const viaConfig = scoreCandidate(
      existing({ name: "Développé couché", category: "Pectoraux", config: { equipment: "barre" } }),
      dataset({ nameEn: "Chest Press", muscleGroup: "chest", equipment: "barbell" }),
    );
    expect(viaHeuristic.score).toBeGreaterThan(0);
    expect(viaConfig.score).toBeGreaterThan(0);
  });
});

describe("scoreExercisePair (bibliothèque d'exercices, §14)", () => {
  it("détecte une similarité forte entre deux exercices Cortex quasi identiques", () => {
    const a = existing({ id: "a", name: "Développé couché", category: "Pectoraux" });
    const b = existing({ id: "b", name: "Développé couché barre", category: "Pectoraux" });
    const result = scoreExercisePair(a, b);
    expect(result.score).toBeGreaterThan(0.5);
  });

  it("recherche aussi dans les alias de l'exercice B (nom canonique différent, alias identique)", () => {
    const a = existing({ id: "a", name: "Tirage vertical", category: "Dos" });
    const b = existing({
      id: "b",
      name: "Lat Pulldown FR",
      category: "Dos",
      aliases: ["Tirage vertical"],
    });
    const result = scoreExercisePair(a, b);
    expect(result.score).toBe(1);
  });

  it("n'est jamais un déclencheur de fusion en lui-même — seulement un score pour suggestion manuelle", () => {
    // scoreExercisePair ne fait qu'appeler scoreCandidate ; classifyMatch reste
    // disponible pour catégoriser le score côté appelant (affichage), mais
    // rien dans ce module n'écrit ni ne fusionne quoi que ce soit.
    const a = existing({ id: "a", name: "Développé couché barre", category: "Pectoraux" });
    const b = existing({ id: "b", name: "Développé couché barre", category: "Pectoraux" });
    const result = scoreExercisePair(a, b);
    expect(result.score).toBe(1);
    expect(typeof result.score).toBe("number");
  });
});
