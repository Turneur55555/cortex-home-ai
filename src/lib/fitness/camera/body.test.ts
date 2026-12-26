import { describe, expect, it } from "vitest";
import { bodyFromLandmarks, readMeasure, trunkLength, type Landmark } from "./body";

type Points = Record<number, [x: number, y: number, visibility?: number]>;

/** 33 points comme les rend le détecteur, en fractions d'image : seul le côté gauche compte ici. */
function landmarks(points: Points) {
  return Array.from({ length: 33 }, (_, index): Landmark => {
    const [x, y, visibility = 1] = points[index] ?? [0.5, 0.5, 0];
    return { x, y, visibility };
  });
}

const TRUNK: Points = { 11: [0.5, 0.2], 12: [0.5, 0.2], 23: [0.5, 0.5], 24: [0.5, 0.5] };

describe("body — des points du détecteur aux mesures", () => {
  it("bras plié à angle droit : 90 degrés, quelle que soit la forme de l'image", () => {
    // Avant-bras horizontal : 0,15 hauteur d'image, soit 0,2 de la largeur en 3:4.
    const body = bodyFromLandmarks(
      landmarks({ ...TRUNK, 13: [0.5, 0.35], 15: [0.7, 0.35] }),
      3 / 4,
    );
    const trunk = trunkLength(body);
    expect(trunk).toBeCloseTo(0.3);
    expect(readMeasure(body, "left", "elbow", trunk).value).toBeCloseTo(90);
    expect(readMeasure(body, "left", "arm", trunk).value).toBeCloseTo(0);
    // La main est à 0,15 sous l'épaule : un demi-buste.
    expect(readMeasure(body, "left", "hand", trunk).value).toBeCloseTo(-0.5);
  });

  it("une mesure ne vaut que ce que vaut son point le moins sûr", () => {
    const body = bodyFromLandmarks(
      landmarks({ ...TRUNK, 13: [0.5, 0.35], 15: [0.7, 0.35, 0.2] }),
      3 / 4,
    );
    expect(readMeasure(body, "left", "elbow", 0.3).seen).toBe(0.2);
    expect(readMeasure(body, "left", "arm", 0.3).seen).toBe(1);
  });
});
