import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { farthestPage, goldPixel, imageNames, squareAround } from "./exercise-images.mjs";

describe("copie des images d'exercices", () => {
  it("prend chaque animation de la bibliothèque une fois, muscles ou pas", async () => {
    expect(imageNames("A|un-squat|qf.i\nB|un-squat\nC|une-fente\n * `nom | animation`\n")).toEqual([
      "un-squat",
      "une-fente",
    ]);
    const data = await readFile("src/lib/fitness/exerciseLibrary.data.ts", "utf8");
    expect(imageNames(data)).toHaveLength(1157);
  });

  it("la vignette montre l'instant le plus loin du départ, pas le milieu de la boucle", () => {
    // Alterné : gauche, retour au départ, droite.
    const pages = [0, 0, 9, 0, 0, 0, 0, 3].flatMap((v) => Array(10).fill(v));
    expect(farthestPage(Uint8Array.from(pages), 20, 4)).toBe(1);
  });

  it("le cadre est carré et contient tout le geste, quitte à dépasser", () => {
    const { left, top, side } = squareAround({ left: 0, top: 100, right: 500, bottom: 300 });
    expect(side).toBe(540);
    expect([left, top]).toEqual([-20, -70]);
  });

  it("la carte : papier transparent, trait clair, muscle or", () => {
    expect(goldPixel(255, 255, 255)).toEqual([0, 0, 0, 0]);
    expect(goldPixel(0, 0, 0)).toEqual([255, 255, 255, 255]);
    const [r, g, b, a] = goldPixel(240, 80, 60);
    expect(a).toBeGreaterThan(230);
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b * 2);
  });
});
