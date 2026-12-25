/**
 * Prévient les écrans qu'une réponse serveur a modifié le store local.
 *
 * Un écran offline-first affiche d'abord ce que l'appareil connaît, sans attendre le réseau ; la
 * relecture serveur se fait derrière. Quand elle apporte du neuf (et seulement là), l'écran se
 * relit. Zéro React ici : `useOfflineSyncDriver` branche l'invalidation.
 */

/** Une hydratation écrit plusieurs tables à la suite : un seul signal pour toute la rafale. */
const SETTLE_MS = 80;

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

export function subscribeLocalDataChanges(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyLocalDataChanged(): void {
  if (listeners.size === 0) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    for (const listener of [...listeners]) listener();
  }, SETTLE_MS);
}
