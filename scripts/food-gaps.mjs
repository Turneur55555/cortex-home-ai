#!/usr/bin/env node
/**
 * Quels aliments n'ont pas encore leur dessin ? — `npm run foods:gaps -- <fichier.json>`
 *
 * Le fichier est un tableau de noms, ou de `{ "name": …, "n": … }` (n : nombre de saisies). Il vient d'une
 * lecture de la base et ne se committe JAMAIS : ce dépôt est public.
 * Affiche la couverture, les noms sans dessin (à compléter dans `lib/nutrition/foodFamilies.ts`), puis tous
 * les autres rangés par famille, pour repérer un mauvais dessin. Lecture seule.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const file = process.argv[2];
if (!file) {
  console.error("Usage : npm run foods:gaps -- <fichier.json>");
  process.exit(1);
}
const rows = JSON.parse(readFileSync(file, "utf8")).map((row) =>
  typeof row === "string" ? { name: row, n: 1 } : { name: row.name, n: Number(row.n ?? 1) },
);

const root = fileURLToPath(new URL("..", import.meta.url));
const server = await createServer({
  root,
  configFile: false,
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
  resolve: { alias: { "@": `${root}src` } },
});
const { recognizeFood } = await server.ssrLoadModule("/src/lib/nutrition/foodFamilies.ts");

const families = new Map();
for (const row of rows) {
  const { family } = recognizeFood(row.name);
  families.set(family, [...(families.get(family) ?? []), row]);
}
const sum = (list) => list.reduce((total, row) => total + row.n, 0);
const gaps = (families.get("autre") ?? []).sort((a, b) => b.n - a.n);
const total = sum(rows);
const drawn = total - sum(gaps);
console.log(
  `${drawn} saisies sur ${total} ont leur dessin (${((100 * drawn) / (total || 1)).toFixed(1)} %)`,
);
console.log(`\nSans dessin (${gaps.length}) :`);
for (const { name, n } of gaps) console.log(`- ${name} (${n})`);
console.log("\nPar famille :");
for (const [family, list] of [...families].sort())
  if (family !== "autre") console.log(`${family} : ${list.map((row) => row.name).join(" | ")}`);

await server.close();
process.exit(0);
