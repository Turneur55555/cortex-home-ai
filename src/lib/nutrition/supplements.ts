// Les compléments : comment s'écrit une dose. Zéro React, zéro réseau.

/** « 3 g », « 2 gélules » : l'unité est un texte libre, saisi « G » ou « Gélules » ; « UI » reste « UI ». */
export function doseOf({ dosage, unit }: { dosage: string | null; unit: string | null }): string {
  const isAcronym = unit != null && unit.length > 1 && unit === unit.toUpperCase();
  return [dosage, isAcronym ? unit : unit?.toLowerCase()].filter(Boolean).join(" ");
}
