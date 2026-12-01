// Origine d'un aliment saisi (`nutrition.entry_source`, `nutrition.food_id`)
// — zéro React, zéro réseau.
//
// Avant le 01/12/2026, une ligne du journal ne disait ni d'où elle venait ni à
// quel aliment du catalogue elle correspondait : impossible de mesurer la
// précision de l'IA, et l'analyse des micronutriments devait retrouver
// l'aliment par son nom. La base ne porte NI CHECK NI clé étrangère sur ces
// colonnes (table offline, voir la migration 20261201120000) : c'est cette
// liste fermée, côté client, qui fait foi.

export const ENTRY_SOURCES = [
  "ai_photo",
  "ai_voice",
  "library",
  "favorite",
  "barcode",
  "habit",
  "recipe",
  "copy",
  "manual",
] as const;

export type EntrySource = (typeof ENTRY_SOURCES)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Identifiant `foods` d'une suggestion de la bibliothèque, s'il en est un :
 * jamais un aliment personnel (`food_custom_foods`), jamais une entrée tirée
 * de l'historique (`used:…`), jamais un identifiant qui n'est pas un uuid.
 */
export function catalogFoodIdOf(food: {
  id?: string | null;
  source?: string | null;
}): string | null {
  const id = food.id ?? "";
  if (!UUID.test(id)) return null;
  if (food.source === "custom") return null;
  return id;
}
