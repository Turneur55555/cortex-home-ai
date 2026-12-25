/**
 * Liste de courses — domaine pur (zéro React) : regroupe les ingrédients par nom et unité. Les
 * quantités d'unités différentes ne sont jamais additionnées entre elles.
 */

import { groupBy } from "@/lib/groupBy";

export interface PlannedIngredient {
  name: string;
  unit?: string | null;
  /** Quantité requise pour une portion de `servings`. */
  quantity?: number | null;
  /** Nombre de portions planifiées. */
  servings: number;
  /** Rayon de courses (regroupement à l'écran). */
  category?: string | null;
}

export interface ShoppingLine {
  name: string;
  unit: string | null;
  quantity: number;
  category: string | null;
}

const norm = (s: string | null | undefined): string => (s ?? "").trim().toLowerCase();
const r2 = (v: number) => Math.round(v * 100) / 100;

export function buildShoppingList(planned: ReadonlyArray<PlannedIngredient>): ShoppingLine[] {
  const lines = new Map<string, ShoppingLine>();
  for (const p of planned) {
    const quantity = r2((p.quantity ?? 0) * p.servings);
    if (!(quantity > 0)) continue;
    const key = `${norm(p.name)}|${norm(p.unit)}`;
    const line = lines.get(key);
    if (line) {
      line.quantity = r2(line.quantity + quantity);
      line.category ||= p.category ?? null;
    } else {
      lines.set(key, {
        name: p.name,
        unit: p.unit ?? null,
        quantity,
        category: p.category ?? null,
      });
    }
  }
  return [...lines.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/** Articles par rayon, rayons triés par nom. */
export const groupByAisle = <T extends { category: string | null }>(items: readonly T[]) =>
  [...groupBy(items, (item) => item.category ?? "Divers")].sort(([a], [b]) =>
    a.localeCompare(b, "fr"),
  );
