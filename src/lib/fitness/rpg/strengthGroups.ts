/**
 * Groupe musculaire d'un exercice de force, pour la carte joueur (`playerCard.ts`) : la catégorie
 * du référentiel (`exercise_reference.category`) décide ; à défaut (une vingtaine de références
 * n'en ont pas — curl inversé, pushdown corde…), quelques mots-clés du nom.
 */

import { normalize } from "@/lib/fitness/exerciseCatalog";

export type StrengthGroup = "pec" | "dos" | "epaules" | "bras" | "jambes";

/** Plancher absolu : rien d'antérieur (décision de Nathan, 02/11/2026). */
export const STRENGTH_FLOOR_DATE = "2026-02-01";

const CATEGORY_GROUPS: Record<string, StrengthGroup> = {
  pectoraux: "pec",
  dos: "dos",
  epaules: "epaules",
  biceps: "bras",
  triceps: "bras",
  "avant bras": "bras",
  jambes: "jambes",
  fessiers: "jambes",
  mollets: "jambes",
};

/** Mots-clés de repli, testés DANS CET ORDRE (les jambes avant « extension », etc.). */
const NAME_KEYWORDS: ReadonlyArray<[StrengthGroup, readonly string[]]> = [
  [
    "jambes",
    [
      "squat",
      "presse a cuisse",
      "leg press",
      "leg extension",
      "leg curl",
      "fente",
      "mollet",
      "fessier",
      "ischio",
      "quadriceps",
      "hip thrust",
      "souleve",
      "chaise",
      "wall sit",
    ],
  ],
  // Farmer's Carry : la prise (avant-bras) lâche la première.
  [
    "bras",
    ["curl", "triceps", "biceps", "pushdown", "extension", "wrist", "marteau", "farmer", "carry"],
  ],
  ["pec", ["pec", "chest", "dips", "ecarte", "developpe couche", "developpe incline", "pompe"]],
  ["epaules", ["epaule", "shoulder", "elevation", "face pull", "oiseau", "militaire"]],
  ["dos", ["tirage", "rowing", "traction", "pull", "dos", "lat "]],
];

export function groupForCategory(category: string | null | undefined): StrengthGroup | null {
  if (!category) return null;
  return CATEGORY_GROUPS[normalize(category)] ?? null;
}

export function groupFromName(name: string): StrengthGroup | null {
  const key = ` ${normalize(name)} `;
  for (const [group, words] of NAME_KEYWORDS) {
    if (words.some((w) => key.includes(w))) return group;
  }
  return null;
}
