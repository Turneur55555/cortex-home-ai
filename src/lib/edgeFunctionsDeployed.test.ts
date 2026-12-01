import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// ============================================================
// Garde-fou — une fonction serveur appelée par l'app est redéployée par la CI.
//
// Constat du 01/12/2026 : `nutrition-analysis` (analyse des micronutriments)
// et `food-lookup` (recherche d'aliments) n'étaient pas dans la liste de
// `.github/workflows/deploy-functions.yml`. Leur code du dépôt pouvait changer
// sans jamais atteindre la production (dernier déploiement manuel : juin et
// juillet 2026). Le même défaut avait déjà touché la saisie vocale en juillet.
//
// Toute fonction de `supabase/functions/` dont le nom apparaît dans `src/`
// doit figurer dans la liste de déploiement — sauf les exceptions connues
// ci-dessous, qui ne peuvent que DIMINUER : les ajouter à la CI demande de
// vérifier d'abord que le code du dépôt est bien celui de la production.
// ============================================================

/** Appelées par l'app mais déployées à la main (dette connue, à résorber). */
const KNOWN_NOT_IN_CI = new Set([
  "analyze-exercise",
  "analyze-exercise-muscles",
  "analyze-wardrobe-item",
  "estimate-body-fat-photo",
  "scan-exercise",
  "verify-exercise-rank",
]);

const ROOT = process.cwd();
const SRC = resolve(ROOT, "src");
const FUNCTIONS = resolve(ROOT, "supabase/functions");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

const functionNames = readdirSync(FUNCTIONS).filter(
  (name) => !name.startsWith("_") && statSync(join(FUNCTIONS, name)).isDirectory(),
);

const srcText = sourceFiles(SRC)
  .map((f) => readFileSync(f, "utf8"))
  .join("\n");

const calledByApp = functionNames.filter((name) => srcText.includes(`"${name}"`));

const workflow = readFileSync(resolve(ROOT, ".github/workflows/deploy-functions.yml"), "utf8");
const deployBlock = workflow.slice(workflow.indexOf("supabase functions deploy"));
const deployed = new Set(
  deployBlock
    .split("\n")
    .map((line) => line.trim().replace(/\\$/, "").trim())
    .filter((line) => /^[a-z0-9-]+$/.test(line)),
);

describe("fonctions serveur appelées par l'app", () => {
  it("la liste de déploiement est lue", () => {
    expect(deployed.has("scan-meal")).toBe(true);
    expect(calledByApp.length).toBeGreaterThan(10);
  });

  it("chacune est redéployée par la CI (hors exceptions connues)", () => {
    const missing = calledByApp.filter((name) => !deployed.has(name) && !KNOWN_NOT_IN_CI.has(name));
    expect(missing).toEqual([]);
  });

  it("les fonctions de l'alimentation sont toutes déployées par la CI", () => {
    for (const name of [
      "scan-meal",
      "parse-meal-text",
      "nutrition-analysis",
      "nutrition-health-insight",
      "food-lookup",
      "recipe-import",
      "recipe-variants",
      "recipe-assistant",
      "scan-fridge",
    ]) {
      expect(deployed.has(name), name).toBe(true);
    }
  });

  it("une exception connue disparaît dès qu'elle est déployée par la CI", () => {
    const stale = [...KNOWN_NOT_IN_CI].filter((name) => deployed.has(name));
    expect(stale).toEqual([]);
  });

  it("une exception connue désigne une fonction qui existe", () => {
    const unknown = [...KNOWN_NOT_IN_CI].filter((name) => !functionNames.includes(name));
    expect(unknown).toEqual([]);
  });
});
