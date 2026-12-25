/**
 * Dernière réponse serveur d'une lecture qui n'a pas de store local, gardée sur l'appareil. Elle
 * s'affiche dès l'ouverture, puis la relecture la remplace : sans elle, un réseau lent montrait un
 * faux vide (« Aucun objectif défini », 0 kcal). Effacée à la déconnexion.
 */

const PREFIX = "cortex.lastKnown.v1:";
const keyOf = (userId: string, name: string) => `${PREFIX}${userId}:${name}`;

interface Remembered<T> {
  data: T;
  updatedAt: number;
}

export function readLastKnown<T>(userId: string | null, name: string): Remembered<T> | null {
  if (!userId) return null;
  try {
    const parsed = JSON.parse(localStorage.getItem(keyOf(userId, name)) ?? "null") as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const { data, updatedAt } = parsed as Partial<Remembered<T>>;
    return data === undefined || typeof updatedAt !== "number" ? null : { data, updatedAt };
  } catch {
    return null;
  }
}

export function writeLastKnown<T>(userId: string, name: string, data: T): void {
  try {
    localStorage.setItem(keyOf(userId, name), JSON.stringify({ data, updatedAt: Date.now() }));
  } catch {
    // Stockage plein ou indisponible : l'écran attendra simplement le serveur.
  }
}

export function forgetLastKnown(userId: string): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(`${PREFIX}${userId}:`)) localStorage.removeItem(key);
    }
  } catch {
    // Stockage indisponible : il n'y avait rien à effacer.
  }
}
