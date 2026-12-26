import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * GARDE-FOU (INVARIANTS §7) — la caméra ne parle à personne. À partir de sa version 1.0, la
 * bibliothèque de posture envoie des statistiques d'usage à Google, sans réglage pour le couper.
 */

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf-8");
const LIBRARY = "node_modules/@mediapipe/tasks-vision";

describe("poseDetector — le corps est lu sur l'iPhone, nulle part ailleurs", () => {
  it("la version de la bibliothèque est figée, dans les deux fichiers de verrouillage aussi", () => {
    expect(JSON.parse(read("package.json")).dependencies["@mediapipe/tasks-vision"]).toBe(
      "0.10.21",
    );
    expect(JSON.parse(read(`${LIBRARY}/package.json`)).version).toBe("0.10.21");
    expect(read("bun.lock")).toContain('"@mediapipe/tasks-vision@0.10.21"');
  });

  it("la version installée n'envoie aucune statistique", () => {
    for (const file of ["vision_bundle.mjs", "wasm/vision_wasm_internal.js"]) {
      expect(read(`${LIBRARY}/${file}`)).not.toMatch(/odml\.pa\.googleapis|play\.google\.com\/log/);
    }
  });

  it("programme et modèle sont servis par Icortex, jamais par un tiers", () => {
    const code = read("src/lib/camera/poseDetector.ts").replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "");
    expect(code).not.toMatch(/https?:/);
    expect(code.match(/\?url"/g)).toHaveLength(3);
    expect(statSync(resolve(process.cwd(), "src/assets/pose/pose_landmarker_lite.task")).size).toBe(
      5_777_746,
    );
  });
});
