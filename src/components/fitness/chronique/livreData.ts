// ============================================================
// LOT C3 — Données/projections d'affichage du Livre (sans JSX).
//
// Séparé de livreParts.tsx pour respecter react-refresh (un fichier de
// composants n'exporte que des composants). Purement présentationnel :
// rareté des Légendes + projection des spécialisations sur l'échelle RPG
// existante (RANK_TIERS + toRankState, comme le Profil). Aucun calcul
// métier — uniquement de l'habillage de données déjà dérivées.
// ============================================================

import type { RankState } from "@/lib/fitness/exerciseRanks";
import { toRankState } from "@/hooks/useExerciseProgression";
import { projectVolumeToRankTier } from "@/lib/fitness/chronicles";
import { gradeName } from "@/lib/fitness/rpg/grade";

// ── Rareté des Légendes (dérivée du niveau déjà calculé) ──────────────────────

// ── Rang RPG d'une spécialisation (même échelle que le Profil) ────────────────

type SpecRank = {
  rank: RankState;
  nextName: string | null;
  gradient: string;
  glow: string;
  text: string;
};

/** Projette le volume d'une spécialisation sur l'échelle RPG existante et
 *  renvoie le RankState d'affichage (via `toRankState`, comme le Profil). */
export function specRankFromVolume(volumeKg: number): SpecRank {
  const { tierIndex, masteryPercent } = projectVolumeToRankTier(volumeKg);
  const rank = toRankState(tierIndex, masteryPercent);
  const nextState = tierIndex >= 29 ? null : toRankState(tierIndex + 1, 0);
  const next = nextState
    ? `${nextState.rank.label} — ${gradeName(nextState.rank.key, nextState.levelInRank)}`
    : null;
  return {
    rank,
    nextName: next,
    gradient: rank.rank.colors.gradient,
    glow: rank.rank.colors.glow,
    text: rank.rank.colors.text,
  };
}
