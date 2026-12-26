/**
 * LES EXERCICES QU'ON MONTRE À L'IA QUAND ELLE EN RECONNAÎT UN, EN PUR.
 *
 * La fonction serveur ne lit que 300 noms et répond toujours par l'un d'eux ; le catalogue en compte
 * 1 200. Coupé tel quel, dans son ordre, il s'arrêtait aux biceps : le scan ne pouvait proposer ni
 * dos, ni épaules, ni jambes, ni pectoraux (corrigé le 26/12/2026).
 */

import { EXERCISE_CATALOG, normalize } from "@/lib/fitness/exerciseCatalog";

const MOST_CANDIDATES = 300;

export interface ExerciseCandidate {
  name: string;
  group: string;
}

interface CatalogRow {
  name: string;
  category: string | null;
  config?: { equipment?: string | null } | null;
}

/** Une photo de salle montre d'abord une machine ou une poulie. */
const ON_A_MACHINE = /machine|poulie/i;

/** `practised` : ce que fait le joueur, le plus probable. Puis les classiques, puis les machines. */
export function exerciseCandidates(
  catalog: readonly CatalogRow[],
  practised: readonly string[],
): ExerciseCandidate[] {
  const rows = new Map(catalog.map((row) => [normalize(row.name), row]));
  const classics = EXERCISE_CATALOG.filter((name) => rows.has(normalize(name)));
  const names = catalog.map((row) => row.name);
  const machines = catalog
    .filter((row) => ON_A_MACHINE.test(row.config?.equipment ?? ""))
    .map((row) => row.name);
  const candidates = new Map<string, ExerciseCandidate>();
  for (const name of [...practised, ...classics, ...machines, ...names]) {
    const key = normalize(name);
    if (candidates.size === MOST_CANDIDATES) break;
    if (!candidates.has(key)) {
      candidates.set(key, { name, group: rows.get(key)?.category ?? "Mes exercices" });
    }
  }
  return [...candidates.values()];
}
