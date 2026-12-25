// Saisie d'une pièce du dressing, commune à l'ajout et à la modification.
import type { WardrobeAddCategoryKey } from "@/hooks/useWardrobe";
import {
  getCharacteristicsConfig,
  type WardrobeFit,
  type WardrobePattern,
  type WardrobeSleeveLength,
  type WardrobeUsage,
} from "./taxonomy";

export interface WardrobeItemDraft {
  category: WardrobeAddCategoryKey | null;
  subcategory: string | null;
  name: string;
  brand: string;
  size: string;
  primaryColor: string;
  sleeveLength: WardrobeSleeveLength | null;
  fit: WardrobeFit | null;
  material: string;
  pattern: WardrobePattern | null;
  usage: WardrobeUsage[];
}

export const EMPTY_WARDROBE_DRAFT: WardrobeItemDraft = {
  category: null,
  subcategory: null,
  name: "",
  brand: "",
  size: "",
  primaryColor: "",
  sleeveLength: null,
  fit: null,
  material: "",
  pattern: null,
  usage: [],
};

/** Champs à enregistrer : ceux qui n'ont pas de sens pour la catégorie choisie sont vidés. */
export function draftToItemFields(draft: WardrobeItemDraft, category: WardrobeAddCategoryKey) {
  const config = getCharacteristicsConfig(category);
  return {
    category,
    name: draft.name,
    brand: draft.brand,
    primaryColor: draft.primaryColor,
    subcategory: draft.subcategory,
    size: draft.size.trim() || undefined,
    sleeveLength: config.sleeveLength ? draft.sleeveLength : null,
    fit: config.fit ? draft.fit : null,
    material: config.material ? draft.material.trim() || null : null,
    pattern: config.pattern ? draft.pattern : null,
    usage: config.usage ? draft.usage : [],
  };
}
