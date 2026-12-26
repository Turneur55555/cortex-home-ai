// L'adresse personnelle où l'iPhone envoie les pesées de la balance (RENPHO → Santé → Raccourcis).
// Elle porte une clé qui ne permet que d'ajouter une pesée ; la base n'en garde que l'empreinte.

import { SUPABASE_URL } from "@/config/supabase-project";

const FUNCTION_NAME = "receive-weigh-in";

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Une adresse neuve, et l'empreinte de sa clé : la même que calcule la fonction serveur. */
export async function newWeighInAddress(): Promise<{ address: string; keyHash: string }> {
  const key = toHex(crypto.getRandomValues(new Uint8Array(24)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return {
    address: `${SUPABASE_URL}/functions/v1/${FUNCTION_NAME}/${key}`,
    keyHash: toHex(new Uint8Array(digest)),
  };
}
