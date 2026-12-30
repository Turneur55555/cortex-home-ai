// « Un seul viseur » : photo, code-barres, étiquette ou dictée, tout ce qui est reconnu devient la même liste
// d'aliments à noter, chacun à sa place sur l'image — zéro React, zéro réseau.
//
// Choisi par Nathan sur trois maquettes (30/12/2026). Trois écrans faisaient le même travail, chacun avec sa
// liste : un yaourt scanné ne rejoignait pas l'assiette photographiée.

import type { ProductLabel } from "../../../supabase/functions/_shared/product-label.ts";
import type { AiMealItem } from "./aiMealGrounding";
import { catalogFoodIdOf } from "./entrySource";
import { recognizeFood } from "./foodFamilies";
import type { FridgeFood } from "./fridge";
import { clampMacroSet } from "./meals";
import { safeGrams } from "./weight";

/** Un point de l'image, en millièmes de sa largeur et de sa hauteur. */
export interface Spot {
  x: number;
  y: number;
}

/** Un aliment reconnu, pas encore noté. */
export interface SeenFood extends FridgeFood {
  id: string;
  /** Sa place sur la photo ; `null` s'il ne s'y voit pas (dicté, scanné, huile de cuisson). */
  spot: Spot | null;
  /** D'où viennent ses valeurs ; `null` : une estimation de l'IA. */
  values: "journal" | "catalog" | "label" | "product" | null;
  /** Le code-barres par lequel il est entré. */
  code: string | null;
}

let seen = 0;
const newId = () => `vu-${++seen}`;

const round1 = (v: number) => Math.round(v * 10) / 10;
/** Au-delà, ce n'est plus un aliment : l'huile pure fait 900 kcal pour 100 g. */
const MAX_KCAL_100 = 900;
const MAX_GRAMS = 5000;
const MAX_NAME = 200;
const nameOf = (name: string) => name.trim().slice(0, MAX_NAME) || "Aliment";

/** Les valeurs pour 100 g d'une portion pesée, dans ce qu'un aliment peut contenir. */
function per100(item: AiMealItem, grams: number) {
  const of = (value: number, max: number) =>
    Number.isFinite(value) ? round1(Math.min(max, Math.max(0, (value / grams) * 100))) : 0;
  return {
    calories: of(item.calories, MAX_KCAL_100),
    proteins: of(item.proteins, 100),
    carbs: of(item.carbs, 100),
    fats: of(item.fats, 100),
  };
}

/** Ce que l'IA a vu ou entendu, déjà rapproché du journal (`groundAiItems`). */
export function seenFromAi(
  items: readonly AiMealItem[],
  source: "ai_photo" | "ai_voice",
): SeenFood[] {
  return items.map((item) => {
    const weight = safeGrams(item.grams);
    const grams = weight == null ? null : Math.min(MAX_GRAMS, weight);
    return {
      id: newId(),
      name: nameOf(item.name),
      ...recognizeFood(item.name),
      grams,
      base: grams == null ? clampMacroSet(item) : (item.per100 ?? per100(item, weight ?? grams)),
      source,
      foodId: item.foodId ?? null,
      spot: item.x != null && item.y != null ? { x: item.x, y: item.y } : null,
      values: item.groundedBy ?? null,
      code: null,
    };
  });
}

const labelBase = (label: ProductLabel) => ({
  calories: label.kcal100,
  proteins: label.proteins100,
  carbs: label.carbs100,
  fats: label.fats100,
});

/** Une étiquette lue, à la portion imprimée ; `code` : le produit vient d'être enregistré avec. */
export function seenFromLabel(label: ProductLabel, code: string | null = null): SeenFood {
  const name = nameOf(label.name ?? "Produit");
  return {
    id: newId(),
    name,
    ...recognizeFood(name),
    grams: label.serving_grams ?? 100,
    base: labelBase(label),
    source: code ? "barcode" : "ai_photo",
    foodId: null,
    spot: null,
    values: "label",
    code,
  };
}

/** Un produit trouvé par son code-barres. */
export function seenFromProduct(
  product: {
    id?: string;
    source?: string;
    name: string;
    calories: number | null;
    proteins: number | null;
    carbs: number | null;
    fats: number | null;
    default_serving?: { grams: number } | null;
  },
  code: string,
): SeenFood {
  const { calories, proteins, carbs, fats } = product;
  const name = nameOf(product.name);
  return {
    id: newId(),
    name,
    ...recognizeFood(name),
    grams: safeGrams(product.default_serving?.grams) ?? 100,
    base: { calories, proteins, carbs, fats },
    source: "barcode",
    foodId: catalogFoodIdOf(product),
    spot: null,
    values: "product",
    code,
  };
}

/** Un code tapé à la main, ou un repas décrit : la même ligne sert aux deux. */
export function readTyped(text: string): { code: string } | { meal: string } | null {
  const clean = text.trim();
  const digits = clean.replace(/[\s-]/g, "");
  if (/^\d{8,14}$/.test(digits)) return { code: digits };
  return clean.length >= 3 ? { meal: clean } : null;
}

// ─── Sur l'image ───────────────────────────────────────────────────────────

interface Size {
  width: number;
  height: number;
}
export interface Box extends Size {
  left: number;
  top: number;
}

/** Part de la photo qu'on accepte de perdre pour qu'elle remplisse l'écran. */
const MAX_CROP = 0.22;

/**
 * Où tombe la photo dans l'écran. Elle le remplit quand elle a presque sa forme ; une photo couchée de la
 * galerie se montre entière, sinon la moitié de l'assiette serait hors champ.
 */
export function placePhoto(photo: Size, stage: Size): Box {
  const across = stage.width / photo.width;
  const down = stage.height / photo.height;
  const cropped = 1 - Math.min(across, down) / Math.max(across, down);
  const scale = cropped <= MAX_CROP ? Math.max(across, down) : Math.min(across, down);
  const width = photo.width * scale;
  const height = photo.height * scale;
  return { width, height, left: (stage.width - width) / 2, top: (stage.height - height) / 2 };
}

/** Un point de la photo, en pixels de l'écran. */
export const spotIn = (spot: Spot, box: Box) => ({
  x: box.left + (spot.x / 1000) * box.width,
  y: box.top + (spot.y / 1000) * box.height,
});

/** Une assiette dessinée : le centre et la taille de chaque aliment, en parts de son diamètre. */
export interface PlatePlace {
  x: number;
  y: number;
  size: number;
}
const FEW: readonly PlatePlace[][] = [
  [],
  [{ x: 0.5, y: 0.5, size: 0.58 }],
  [
    { x: 0.35, y: 0.46, size: 0.48 },
    { x: 0.69, y: 0.56, size: 0.4 },
  ],
  [
    { x: 0.35, y: 0.38, size: 0.48 },
    { x: 0.7, y: 0.42, size: 0.38 },
    { x: 0.48, y: 0.74, size: 0.34 },
  ],
  [
    { x: 0.36, y: 0.37, size: 0.5 },
    { x: 0.7, y: 0.35, size: 0.37 },
    { x: 0.33, y: 0.74, size: 0.32 },
    { x: 0.69, y: 0.71, size: 0.27 },
  ],
];
export const MAX_ON_PLATE = 8;

/** Le premier aliment est le plus gros ; au-delà de quatre, les autres tournent autour de lui. */
export function platePlaces(count: number): PlatePlace[] {
  const shown = Math.min(count, MAX_ON_PLATE);
  if (shown < FEW.length) return FEW[shown];
  const around = shown - 1;
  const ring = Array.from({ length: around }, (_, i) => {
    const angle = (i / around) * 2 * Math.PI - Math.PI / 2 - Math.PI / around;
    return { x: 0.5 + 0.33 * Math.cos(angle), y: 0.5 + 0.33 * Math.sin(angle), size: 0.26 };
  });
  return [{ x: 0.5, y: 0.5, size: 0.36 }, ...ring];
}

export const TAG = { height: 44, gap: 8, side: 14, anchor: 44 } as const;
/** Les étiquettes s'écartent du milieu, pour laisser l'assiette visible. */
const SPREAD = 1.35;

export interface PlacedTag {
  id: string;
  side: "left" | "right";
  top: number;
  /** Le trait part de sous l'étiquette et finit sur l'aliment. */
  line: { x1: number; y1: number; x2: number; y2: number };
}

/**
 * Une étiquette par aliment, sur les bords, sans jamais se chevaucher. Les aliments arrivent du plus au moins
 * important : les derniers restent sans étiquette quand la place manque, et se lisent dans la liste du bas.
 */
export function placeTags(
  spots: ReadonlyArray<{ id: string; x: number; y: number }>,
  width: number,
  free: { top: number; bottom: number },
): PlacedTag[] {
  const step = TAG.height + TAG.gap;
  const room = Math.max(0, Math.floor((free.bottom - free.top + TAG.gap) / step));
  const kept = [...spots.slice(0, room * 2)].sort((a, b) => a.x - b.x);
  const wanted = kept.filter((spot) => spot.x < width / 2).length;
  const onLeft = Math.min(room, Math.max(wanted, kept.length - room));
  const middle = (free.top + free.bottom) / 2;

  const column = (list: typeof kept, side: "left" | "right"): PlacedTag[] => {
    const sorted = [...list].sort((a, b) => a.y - b.y);
    const tops = sorted.map((spot) =>
      Math.max(free.top, middle + (spot.y - middle) * SPREAD - TAG.height / 2),
    );
    for (let i = 1; i < tops.length; i++) tops[i] = Math.max(tops[i], tops[i - 1] + step);
    for (let i = tops.length - 1, limit = free.bottom - TAG.height; i >= 0; i--) {
      tops[i] = Math.min(tops[i], limit);
      limit = tops[i] - step;
    }
    return sorted.map((spot, i) => ({
      id: spot.id,
      side,
      top: tops[i],
      line: {
        x1: side === "left" ? TAG.side + TAG.anchor : width - TAG.side - TAG.anchor,
        y1: tops[i] + TAG.height / 2,
        x2: spot.x,
        y2: spot.y,
      },
    }));
  };
  return [...column(kept.slice(0, onLeft), "left"), ...column(kept.slice(onLeft), "right")];
}
