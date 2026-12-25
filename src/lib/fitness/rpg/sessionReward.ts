// ============================================================
// Écran de récompense de fin de séance — assemblage pur (zéro React).
//
// Transforme les `xp_events` d'UNE séance (déjà versés par le serveur, voir
// migration 20260717120000) en un récapitulatif prêt à afficher : total,
// record, transition de niveau. Aucune règle d'économie
// n'est décidée ici (le serveur est l'autorité) — on ne fait que présenter.
// ============================================================

import { titleProgressForXp, type TitleProgress } from "./titleProgress";

/** Une ligne d'XP versée pour la séance (miroir de la table `xp_events`). */
export interface SessionXpEvent {
  source: string;
  amount: number;
}

/** Somme d'XP versée pour la séance. */
export function totalSessionXp(events: SessionXpEvent[]): number {
  return events.reduce((sum, e) => sum + (e.amount > 0 ? e.amount : 0), 0);
}

/** La séance a-t-elle été récompensée pour un nouveau record ? */
export function hasRecordXp(events: SessionXpEvent[]): boolean {
  return events.some((e) => e.source === "pr_muscu" && e.amount > 0);
}

export interface LevelTransition {
  xpBefore: number;
  xpAfter: number;
}

/** XP avant/après, à partir des compteurs AUTORITATIFS du serveur (`workouts.xp_before/xp_after`). */
export function buildLevelTransitionFromServer(xpBefore: number, xpAfter: number): LevelTransition {
  const before = Math.max(0, Math.floor(xpBefore));
  return { xpBefore: before, xpAfter: Math.max(before, Math.floor(xpAfter)) };
}

interface TitleTransition {
  before: TitleProgress;
  after: TitleProgress;
  /** true si le Titre OU le Grade a changé pendant la séance. */
  gradeUp: boolean;
}

/**
 * Transition de Titre/Grade (progression principale) induite par la
 * séance, à partir de l'XP avant/après. Affichage uniquement : le Reward
 * Engine (serveur) a déjà décidé des montants, ce module ne fait que
 * dériver le Titre/Grade correspondant (moteur `titleProgress`,
 * indépendant de la courbe de Niveau historique).
 */
export function buildTitleTransition(xpBefore: number, xpAfter: number): TitleTransition {
  const before = titleProgressForXp(xpBefore);
  const after = titleProgressForXp(xpAfter);
  return {
    before,
    after,
    gradeUp: after.tierIndex > before.tierIndex,
  };
}
