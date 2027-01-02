/** L'adresse de Corps : la page entière, et ce qu'un lien peut y ouvrir. Logique PURE (zéro React). */

import { z } from "zod";

/** `?ouvre=` : une feuille, ou « Tes 7 derniers jours » pour les compléments. */
const CORPS_DOORS = ["poids", "point", "objectif", "mesures", "scans", "complements"] as const;
export type CorpsDoor = (typeof CORPS_DOORS)[number];

/** Une valeur invalide est ignorée. `onglet` est l'ancien paramètre (Objectif, Mesures, Santé). */
export const corpsSearchSchema = z.object({
  ouvre: z.enum(CORPS_DOORS).optional().catch(undefined),
  onglet: z.string().optional().catch(undefined),
});

/** Les trois anciens onglets : l'objectif et la santé sont dans une feuille, les mesures sur la page. */
export const doorOfLegacyTab = (onglet: string): CorpsDoor | undefined =>
  onglet === "objectif" || onglet === "sante" ? "objectif" : undefined;
