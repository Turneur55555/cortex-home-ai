/**
 * Les trois détails de l'écran Corps (E19) : Objectif | Mesures | Santé.
 *
 * Logique PURE (zéro React). « Santé nutritionnelle », autrefois un lien perdu dans « Mes espaces »,
 * est absorbée par Corps : une seule porte au lieu de deux.
 */

import { z } from "zod";

export const CORPS_TAB_KEYS = ["objectif", "mesures", "sante"] as const;
export type CorpsTabKey = (typeof CORPS_TAB_KEYS)[number];

export const CORPS_TAB_LABELS: Record<CorpsTabKey, string> = {
  objectif: "Objectif",
  mesures: "Mesures",
  sante: "Santé",
};

/** Les trois détails, tels que la page courte de Corps les présente. */
export const CORPS_TAB_LINKS: Record<CorpsTabKey, { title: string; detail: string }> = {
  objectif: { title: "Mon objectif", detail: "Rythme, trajectoire, modifier" },
  mesures: { title: "Mes mesures", detail: "Mensurations, masse grasse, historique" },
  sante: { title: "Santé en détail", detail: "Calcul des calories, macros, activité" },
};

/** `?onglet=` — absent ou invalide : la page courte. Jamais fatal. */
export const corpsSearchSchema = z.object({
  onglet: z.enum(CORPS_TAB_KEYS).optional().catch(undefined),
});
