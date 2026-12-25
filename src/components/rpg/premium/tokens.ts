// ============================================================
// Signature visuelle CORTEX — tokens de design premium partagés.
//
// UNE seule source pour les courbes d'animation des écrans premium (carte, fin de séance, Chroniques).
// Purement des constantes ; les couleurs vivent dans `styles.css` et `rpg/appTheme.ts`.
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
