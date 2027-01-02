// Les adresses personnelles où l'iPhone envoie une pesée, un scan ou son activité, par l'app Raccourcis. Chacune porte
// une clé qui ne permet que d'ajouter ; la base n'en garde que l'empreinte.

import { SUPABASE_URL } from "@/config/supabase-project";

/** La fonction serveur qui reçoit : chacune a ses propres adresses. */
type Receiver = "receive-weigh-in" | "receive-scan" | "receive-activity";

export interface PersonalAddress {
  address: string;
  keyHash: string;
}

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Une adresse neuve, et l'empreinte de sa clé : la même que calcule la fonction serveur. */
export async function newPersonalAddress(receiver: Receiver): Promise<PersonalAddress> {
  const key = toHex(crypto.getRandomValues(new Uint8Array(24)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return {
    address: `${SUPABASE_URL}/functions/v1/${receiver}/${key}`,
    keyHash: toHex(new Uint8Array(digest)),
  };
}
