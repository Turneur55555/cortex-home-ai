/** Les trois détails du corps, derrière Profil : Objectif | Mesures | Santé. Logique PURE (zéro React). */

import { z } from "zod";

export const CORPS_TAB_KEYS = ["objectif", "mesures", "sante"] as const;
export type CorpsTabKey = (typeof CORPS_TAB_KEYS)[number];

export const CORPS_TAB_LABELS: Record<CorpsTabKey, string> = {
  objectif: "Objectif",
  mesures: "Mesures",
  sante: "Santé",
};

/** `?onglet=` — absent ou invalide : Profil, qui en est la page courte. Jamais fatal. */
export const corpsSearchSchema = z.object({
  onglet: z.enum(CORPS_TAB_KEYS).optional().catch(undefined),
});
