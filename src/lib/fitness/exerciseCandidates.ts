/**
 * LES EXERCICES QU'ON MONTRE À L'IA QUAND ELLE EN RECONNAÎT UN, EN PUR.
 *
 * La fonction serveur ne lit que 300 noms et répond toujours par l'un d'eux. Le catalogue en compte
 * 1 477, rangés par groupe dans l'ordre alphabétique : coupé tel quel, il s'arrêtait aux biceps, et
 * le scan ne pouvait proposer ni dos, ni épaules, ni jambes, ni pectoraux (corrigé le 26/12/2026).
 */

import { normalize } from "@/lib/fitness/exerciseCatalog";

const MOST_CANDIDATES = 300;

export interface ExerciseCandidate {
  name: string;
  group: string;
}

interface CatalogRow {
  name: string;
  category: string | null;
  /** Renseigné sur les 1 283 exercices du dataset importé, surtout des variantes rares. */
  config?: { equipment?: string | null } | null;
}

/** `practised` : ce que fait le joueur, le plus probable d'abord. Puis le catalogue d'origine. */
export function exerciseCandidates(
  catalog: readonly CatalogRow[],
  practised: readonly string[],
): ExerciseCandidate[] {
  const groups = new Map(catalog.map((row) => [normalize(row.name), row.category]));
  const candidates = new Map<string, ExerciseCandidate>();
  const names = catalog.filter((row) => !row.config?.equipment).map((row) => row.name);
  for (const name of [...practised, ...names]) {
    const key = normalize(name);
    if (candidates.size === MOST_CANDIDATES) break;
    if (!candidates.has(key)) {
      candidates.set(key, { name, group: groups.get(key) ?? "Mes exercices" });
    }
  }
  return [...candidates.values()];
}
