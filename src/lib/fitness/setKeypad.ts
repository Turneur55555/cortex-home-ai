/**
 * LE PAVÉ D'UNE SÉRIE : CE QUI EST TAPÉ, ET CE QUE ÇA VEUT DIRE.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro couleur). Le même pavé sert pendant une séance (`NumberPad`) et pour
 * corriger une séance finie (`SetEditor`) : ce qui n'est pas un nombre exploitable n'en sort jamais (INVARIANTS §2.4).
 */

import { parseSetFieldInput } from "@/lib/fitness/sets";
import { heldFor, parseHold, type Effort, type EffortField } from "@/lib/fitness/timedSets";

export type PadField = "weight" | EffortField;

export const ERASE = "⌫";
export const COMMA = ",";
const MAX_LENGTH: Record<PadField, number> = { weight: 6, reps: 6, time: 4 };

/** Ce qui est tapé, après cette touche. Une virgule ne sert qu'à une charge, une seule fois. */
export function typeKey(text: string, key: string, field: PadField): string {
  if (key === ERASE) return text.slice(0, -1);
  if (key === COMMA && (field !== "weight" || text.includes(COMMA))) return text;
  return (text + key).slice(0, MAX_LENGTH[field]);
}

/** Le nombre tapé, ou `null` : illisible, hors bornes, ou zéro répétition. */
export function readTyped(field: PadField, text: string): number | null {
  if (field === "time") return parseHold(text);
  const parsed = parseSetFieldInput(field, text);
  if (parsed.kind !== "value") return null;
  return field === "weight" || parsed.value > 0 ? parsed.value : null;
}

/** Le texte tel qu'il s'affiche pendant la frappe. */
export const showTyped = (field: PadField, text: string): string =>
  field === "time" ? typedClock(text) : text;

/** « 130 » → « 1:30 » : les chiffres entrent par la droite, comme sur un minuteur. */
function typedClock(digits: string): string {
  const padded = digits.replace(/^0+/, "").padStart(3, "0");
  return `${padded.slice(0, -2)}:${padded.slice(-2)}`;
}

/** L'effort que ce nombre décrit : des répétitions, ou un temps tenu. */
export const typedEffort = (field: EffortField, value: number): Effort =>
  field === "time" ? heldFor(value) : { reps: value };
