/**
 * LES COURBES D'UN EXERCICE, EN PUR : une valeur par séance, selon ce qu'on regarde.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro couleur). Une séance qui n'a rien à dire (charge pas notée) n'a pas
 * de point : on ne trace pas un zéro.
 */

import type { PerformedSet } from "@/lib/fitness/performedSets";
import { bestEstimated1RM, setsTonnage } from "@/lib/fitness/sets";
import type { StairKind } from "@/lib/fitness/stairs";
import { heldSeconds } from "@/lib/fitness/timedSets";

export type CurveId = "load" | "volume" | "oneRM" | "reps" | "time";

interface Curve {
  label: string;
  unit: string;
  of: (sets: readonly PerformedSet[]) => number;
}

const top = (sets: readonly PerformedSet[], of: (set: PerformedSet) => number | null) =>
  Math.max(0, ...sets.map((set) => of(set) ?? 0));

export const CURVES: Record<CurveId, Curve> = {
  load: { label: "Charge", unit: "kg", of: (sets) => top(sets, (set) => set.weight) },
  // En tonnes : 2 450 kg se lisent moins bien que 2,5 t sur un axe.
  volume: { label: "Volume", unit: "t", of: (sets) => setsTonnage([...sets]) / 1000 },
  oneRM: { label: "1RM estimé", unit: "kg", of: (sets) => bestEstimated1RM([...sets]) ?? 0 },
  reps: { label: "Répétitions", unit: "reps", of: (sets) => top(sets, (set) => set.reps) },
  time: { label: "Temps", unit: "s", of: (sets) => top(sets, heldSeconds) },
};

/** Les courbes qui ont un sens pour cet exercice. Au temps, ni volume ni 1RM. */
export function curvesFor(
  kind: StairKind,
  sessions: ReadonlyArray<{ sets: readonly PerformedSet[] }>,
): CurveId[] {
  if (kind !== "load") return [kind];
  const isTimed = sessions.some(({ sets }) => sets.some((set) => heldSeconds(set) !== null));
  return isTimed ? ["load", "time"] : ["load", "volume", "oneRM"];
}

export interface CurvePoint {
  date: string;
  value: number;
}

export function curveOf(
  id: CurveId,
  sessions: ReadonlyArray<{ date: string; sets: readonly PerformedSet[] }>,
): CurvePoint[] {
  return sessions
    .map(({ date, sets }) => ({ date, value: Math.round(CURVES[id].of(sets) * 100) / 100 }))
    .filter(({ value }) => value > 0);
}

/** La moyenne des trente derniers jours, et ce qui a changé depuis la première séance, en pour cent. */
export function curveFacts(
  points: readonly CurvePoint[],
  today: string,
): { average: number | null; change: number | null } {
  const since = new Date(new Date(`${today}T12:00:00Z`).getTime() - 30 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const recent = points.filter(({ date }) => date >= since);
  const [first] = points;
  const last = points[points.length - 1];
  return {
    average:
      recent.length === 0
        ? null
        : recent.reduce((sum, { value }) => sum + value, 0) / recent.length,
    change: points.length < 2 ? null : Math.round(((last.value - first.value) / first.value) * 100),
  };
}
