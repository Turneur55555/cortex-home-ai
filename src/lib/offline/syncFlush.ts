import { getIsOnline } from "./networkStatus";
import { notifyLocalDataChanged } from "./localDataChanges";
import { requestSyncPass } from "./syncRuntime";

/**
 * CHANTIER 4 (CRIT-03) — demande un passage IMMÉDIAT de la sync queue.
 *
 * POURQUOI
 * --------
 * La clôture d'une séance est une écriture offline-first : elle est locale,
 * puis poussée par la queue. Or c'est son ARRIVÉE EN BASE qui déclenche le
 * trigger `award_xp_on_workout_complete`, donc la récompense. Sans ce coup de
 * pouce, la clôture attend le prochain balayage automatique de
 * `useOfflineSync` (jusqu'à 4 s) avant même de partir, et l'écran de
 * récompense reste inutilement en attente.
 *
 * Ce n'est PAS un délai qui masque une course : on ne fait pas patienter
 * l'écran, on déclenche plus tôt le travail réel dont il attend le résultat.
 * L'écran, lui, n'affiche jamais de valeur non confirmée (cf.
 * `lib/fitness/rpg/rewardConfirmation.ts`), que ce passage réussisse ou non.
 *
 * CONTRAT (chantier 1 respecté)
 * -----------------------------
 * Le passage prend le MÊME verrou que le balayage (`syncRuntime`, INVARIANTS §1.5). Il appelait
 * auparavant le moteur directement : deux passes tournaient alors ensemble, un exercice partait
 * avant sa séance, le serveur le refusait et l'XP arrivait 7 à 12 s plus tard. Volontairement
 * fire-and-forget : la clôture ne doit jamais bloquer l'utilisateur sur un
 * aller-retour réseau, et un échec repart tout seul par le backoff normal.
 */
export function requestSyncFlush(userId: string | null | undefined): void {
  if (!userId || !getIsOnline()) return;
  requestSyncPass(userId, (result) => {
    if (result.succeeded > 0 || result.conflicted > 0) notifyLocalDataChanged();
  }).catch(() => {
    // Échec réseau : l'opération reste en file et repartira avec le backoff
    // normal (chantier 1). Rien à signaler ici — l'écran de récompense
    // affiche déjà un état honnête tant que rien n'est confirmé.
  });
}
