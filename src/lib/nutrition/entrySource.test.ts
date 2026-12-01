import { describe, expect, it } from "vitest";
import { catalogFoodIdOf, ENTRY_SOURCES } from "./entrySource";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("catalogFoodIdOf", () => {
  it("garde l'identifiant d'un aliment du catalogue", () => {
    expect(catalogFoodIdOf({ id: ID, source: "usda" })).toBe(ID);
    expect(catalogFoodIdOf({ id: ID })).toBe(ID);
  });

  it("jamais un aliment personnel, une entrée d'historique ou un identifiant libre", () => {
    expect(catalogFoodIdOf({ id: ID, source: "custom" })).toBeNull();
    expect(catalogFoodIdOf({ id: "used:poulet", source: "local" })).toBeNull();
    expect(catalogFoodIdOf({ id: null })).toBeNull();
  });
});

describe("ENTRY_SOURCES", () => {
  it("liste fermée, sans doublon", () => {
    expect(new Set(ENTRY_SOURCES).size).toBe(ENTRY_SOURCES.length);
  });
});
