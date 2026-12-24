// ============================================================
// Signature visuelle CORTEX — tokens de design premium partagés.
//
// UNE seule source pour le langage graphique du RPG : courbes d'animation,
// durées, respiration, halos. Réutilisé par tous les écrans premium (Hero,
// montées de rang, récompenses, Chroniques) qui affichent
// un rang via `RankIllustration` (src/components/rpg/RankIllustration.tsx +
// src/assets/ranks) — pour que chaque écran appartienne au même univers.
//
// Purement des constantes, zéro dépendance. Aucune couleur de rang ici : les
// couleurs viennent de `exerciseRanks.ts` (par rang).
// ============================================================

/** Entrée « premium » — décélération franche puis pose douce. */
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/**
 * Révélation en cascade : delay d'un élément d'index i (secondes). Donne le
 * rythme « les choses arrivent une à une », signature des écrans premium.
 */
export function stagger(i: number, base = 0.08, start = 0.05): number {
  return start + i * base;
}
