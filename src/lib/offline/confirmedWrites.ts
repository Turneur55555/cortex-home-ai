/**
 * ÉCRITURES CONFIRMÉES PENDANT UNE LECTURE — ce qui rend une réponse serveur PÉRIMÉE.
 *
 * Une lecture serveur est une photo prise à son départ. Si la file envoie une ligne pendant que la
 * réponse revient, la photo ne montre pas cette écriture : l'appliquer telle quelle remettrait en
 * local l'ancienne valeur (une série validée redevient « à faire »), effacerait une ligne qui vient
 * d'être créée, ou ferait réapparaître une ligne qui vient d'être supprimée — jusqu'à la lecture
 * suivante. `syncStatus: "pending"` ne protège plus à ce moment-là : l'écriture est déjà confirmée.
 *
 * D'où ce repère : on le prend AVANT la lecture (`readMarker`), et l'hydratation ignore toute ligne
 * confirmée depuis (`confirmedSince`). Un compteur plutôt qu'une heure : aucun écart d'horloge entre
 * le téléphone et le serveur ne peut fausser la comparaison. En mémoire, comme la lecture qu'il
 * protège : une page rechargée relit tout.
 */

const confirmedAt = new Map<string, number>();
let confirmations = 0;

const recordKey = (table: string, id: string) => `${table}::${id}`;

/** À appeler AVANT de réécrire (ou d'effacer) la ligne locale confirmée par le serveur. */
export function markWriteConfirmed(table: string, id: string): void {
  confirmations += 1;
  confirmedAt.set(recordKey(table, id), confirmations);
}

/** Repère à prendre AVANT une lecture serveur, à remettre à l'hydratation. */
export function readMarker(): number {
  return confirmations;
}

/** Cette ligne a-t-elle été confirmée par le serveur depuis le repère ? */
export function confirmedSince(marker: number, table: string, id: string): boolean {
  return (confirmedAt.get(recordKey(table, id)) ?? 0) > marker;
}
