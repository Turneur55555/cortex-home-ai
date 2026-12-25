// Choix des muscles d'une séance : à partir de la carte de récupération, lesquels sont encore
// fatigués ou en récupération, et lesquels sont prêts.
// Zéro import React, zéro couleur — domaine pur.
import type { MuscleId } from "./muscleMapping";
import type { MuscleRecovery, RecoveryStatus } from "./recovery";

/** Sévérité : plus la valeur est haute, moins le muscle est récupéré. */
const SEVERITY: Record<RecoveryStatus, number> = {
  fatigued: 3,
  recovering: 2,
  unknown: 1,
  ready: 0,
};

/** Statut le plus défavorable parmi un ensemble de muscles (groupe UI agrégé). */
export function worstStatus(ids: MuscleId[], map: Map<MuscleId, MuscleRecovery>): RecoveryStatus {
  let worst: RecoveryStatus | null = null;
  for (const id of ids) {
    const rec = map.get(id);
    if (!rec) continue;
    if (worst === null || SEVERITY[rec.status] > SEVERITY[worst]) worst = rec.status;
  }
  return worst ?? "unknown";
}

type RecoveryNote = { label: string; hoursRemaining: number | null };

/** Muscles sélectionnés encore fatigués / en récupération, dédupliqués par label. */
export function selectionRecovery(
  ids: MuscleId[],
  map: Map<MuscleId, MuscleRecovery>,
): { fatigued: RecoveryNote[]; recovering: RecoveryNote[] } {
  const fatigued: RecoveryNote[] = [];
  const recovering: RecoveryNote[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    const rec = map.get(id);
    if (!rec || seen.has(rec.label)) continue;
    if (rec.status === "fatigued") {
      fatigued.push({ label: rec.label, hoursRemaining: rec.hoursRemaining });
      seen.add(rec.label);
    } else if (rec.status === "recovering") {
      recovering.push({ label: rec.label, hoursRemaining: rec.hoursRemaining });
      seen.add(rec.label);
    }
  }
  return { fatigued, recovering };
}
