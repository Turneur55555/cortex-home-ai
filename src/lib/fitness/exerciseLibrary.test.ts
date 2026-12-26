import { describe, expect, it } from "vitest";
import { EXERCISE_CATALOG, normalize } from "./exerciseCatalog";
import { exerciseAnimation, exerciseThumbnail, libraryWork } from "./exerciseLibrary";
import { LIBRARY, PRACTISED } from "./exerciseLibrary.data";
import { catalogGroupOf, exerciseToMuscles, MUSCLE_META } from "./muscleMapping";
import { resolveMuscleRoles } from "./analysis/muscleRoles";
import { isHeldExercise } from "./timedSets";

const lines = (list: string) => list.trim().split("\n");
const library = lines(LIBRARY);
const all = [...library, ...lines(PRACTISED)];

describe("la bibliothèque d'exercices", () => {
  it("chaque ligne a un nom, une animation, et des muscles connus de l'app", () => {
    for (const line of library) expect(line).toMatch(/^[^|]+\|[a-z0-9-]+\|[pdebtaoqifmzvl.]+\*?$/);
    for (const line of lines(PRACTISED)) expect(line).toMatch(/^[^|]+\|[a-z0-9-]+(\|[a-z.]+)?$/);
    for (const line of library) {
      const work = libraryWork(line.split("|")[0]);
      expect(work?.primary.length, line).toBeGreaterThan(0);
      for (const m of [...work!.primary, ...work!.secondary]) expect(MUSCLE_META[m]).toBeDefined();
    }
  });

  it("un nom ne désigne qu'un exercice", () => {
    const names = all.map((line) => normalize(line.split("|")[0]));
    expect(names.length - new Set(names).size).toBe(0);
  });

  it("les 1 157 animations servent toutes", () => {
    expect(new Set(all.map((line) => line.split("|")[1])).size).toBe(1157);
  });

  it("ce que l'app propose d'elle-même a toujours son animation et ses muscles", () => {
    for (const name of EXERCISE_CATALOG) {
      expect(exerciseAnimation(name), name).not.toBeNull();
      expect(exerciseToMuscles(name).length, name).toBeGreaterThan(0);
    }
  });
});

describe("l'image d'un exercice", () => {
  it("se trouve par son nom, sans réseau, quelle que soit la façon de l'écrire", () => {
    expect(exerciseAnimation("Fente avant haltères")).toMatch(
      /\/exercise-catalog\/animations\/dumbbell-forward-lunge\.webp$/,
    );
    expect(exerciseAnimation("  FENTE AVANT HALTERES ")).toBe(
      exerciseAnimation("Fente avant haltères"),
    );
    expect(exerciseAnimation("Rotation externe de l'épaule à la poulie")).toBe(
      exerciseAnimation("Rotation externe de l’épaule à la poulie"),
    );
  });

  it("passe devant la photo du joueur, qui reste là pour ce que la bibliothèque ignore", () => {
    expect(exerciseThumbnail("Dips", "photo.jpg")).toMatch(/\/thumbnails\/chest-dip\.webp$/);
    expect(exerciseAnimation("Tirage du club")).toBeNull();
    expect(exerciseThumbnail("Tirage du club", "photo.jpg")).toBe("photo.jpg");
    expect(exerciseThumbnail("Tirage du club")).toBeNull();
    expect(exerciseThumbnail(null)).toBeNull();
  });
});

describe("ce que travaille un exercice", () => {
  it("vient de la bibliothèque, pas d'un mot de son nom", () => {
    // « incline » faisait de ce curl un exercice de pectoraux.
    expect(exerciseToMuscles("Curl incliné haltères")).toEqual(["biceps", "avant-bras"]);
    expect(exerciseToMuscles("Oiseau sur banc incliné haltères")[0]).toBe("epaules");
    expect(resolveMuscleRoles("Étirement du mollet debout").primary).toEqual(["mollets"]);
    expect(catalogGroupOf("Adducteur machine")).toBe("Jambes");
  });

  it("ne change pas pour ce qui est déjà dans l'historique", () => {
    expect(libraryWork("Traction prise neutre")).toBeNull();
    expect(exerciseToMuscles("Traction prise neutre")).toEqual(["dos", "biceps"]);
    expect(exerciseToMuscles("Chaise")).toEqual(["quadriceps"]);
    // 22 séances d'élévations latérales sans aucun muscle : le pluriel échappait à la règle.
    expect(exerciseToMuscles("Élévations latérales câble")).toEqual(["epaules"]);
  });

  it("dit aussi ce qui se compte au temps", () => {
    expect(["Front lever", "Marche valise haltère", "Rameur"].map(isHeldExercise)).toEqual([
      true,
      true,
      true,
    ]);
    expect(["Planche avec rotation", "Pompes et planche latérale"].map(isHeldExercise)).toEqual([
      false,
      false,
    ]);
  });
});
