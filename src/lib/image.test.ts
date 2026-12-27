import { describe, expect, it } from "vitest";
import { computeCoverDimensions, computeDownscaleDimensions } from "./image";

describe("computeDownscaleDimensions", () => {
  it("ne modifie pas une image déjà plus petite que la limite", () => {
    expect(computeDownscaleDimensions(800, 600, 1280)).toEqual({
      width: 800,
      height: 600,
    });
  });

  it("réduit une image trop grande en conservant le ratio", () => {
    const result = computeDownscaleDimensions(4000, 3000, 1280);
    expect(result.width).toBe(1280);
    expect(result.height).toBe(960);
  });

  it("ne fait jamais d'agrandissement (upscale)", () => {
    const result = computeDownscaleDimensions(200, 100, 1280);
    expect(result.width).toBe(200);
    expect(result.height).toBe(100);
  });

  it("gère les images très hautes (portrait) sans dépasser la limite en hauteur", () => {
    const result = computeDownscaleDimensions(600, 5000, 1280);
    expect(result.height).toBe(1280);
    expect(result.width).toBe(154); // 600 * (1280/5000), arrondi
  });
});

describe("computeCoverDimensions", () => {
  it("une photo tout en hauteur garde sa largeur utile", () => {
    expect(computeCoverDimensions(1200, 2600, 768)).toEqual({ width: 768, height: 1664 });
    expect(computeCoverDimensions(4000, 3000, 768)).toEqual({ width: 1024, height: 768 });
  });

  it("ne fait jamais d'agrandissement", () => {
    expect(computeCoverDimensions(300, 650, 768)).toEqual({ width: 300, height: 650 });
  });
});
