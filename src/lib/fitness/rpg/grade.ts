// ============================================================
// Nommage des Grades (P2) — purement présentiel.
//
// Chaque famille de Rang (Mortel, Guerrier, Héros, Colosse, Olympien,
// Titan) contient LEVELS_PER_RANK positions ; l'ancien affichage
// utilisait des chiffres romains (I..V). P2 remplace ce libellé par un
// GRADE nommé, plus lisible pour le joueur ("Accompli" plutôt que "III").
//
// Aucune logique métier : le calcul du rang/tier reste dans le moteur Rang
// (`lib/fitness/rank/engine.ts`) et dans `toRankState`. Ce module ne fait
// que traduire `levelInRank` (1..5) en libellé pour l'UI.
// ============================================================

import { LEVELS_PER_RANK, type RankKey } from "@/lib/fitness/exerciseRanks";

/**
 * Grades nommés à l'intérieur d'une famille (positions 1..5), propres à
 * chaque Rang — pas de liste unique commune à tous les rangs : la
 * progression d'un Titan ne se raconte pas avec les mêmes mots que celle
 * d'un Olympien.
 */
export const GRADE_NAMES: Record<RankKey, readonly [string, string, string, string, string]> = {
  mortel: ["Éveillé", "Initié", "Aguerri", "Accompli", "Émérite"],
  guerrier: ["Écuyer", "Combattant", "Champion", "Vainqueur", "Invaincu"],
  heros: ["Célèbre", "Admiré", "Glorieux", "Légendaire", "Mythique"],
  colosse: ["Colossal", "Implacable", "Dominateur", "Inébranlable", "Souverain"],
  olympien: ["Divin", "Sacré", "Céleste", "Immortel", "Exalté"],
  titan: ["Originel", "Ancestral", "Absolu", "Transcendant", "Omnipotent"],
};

/** Libellé du grade pour une famille de rang et une position 1..LEVELS_PER_RANK. */
export function gradeName(rankKey: RankKey, levelInRank: number): string {
  const idx = Math.max(1, Math.min(LEVELS_PER_RANK, levelInRank)) - 1;
  return GRADE_NAMES[rankKey][idx];
}

/** Formatage FR d'une XP entière avec espace fine insécable comme séparateur. */
export function formatXp(xp: number): string {
  return Math.max(0, Math.round(xp)).toLocaleString("fr-FR").replace(/\s/g, "\u202f");
}
