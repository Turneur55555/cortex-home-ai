/**
 * LE RECORD PENDANT LA SÉANCE : LA RÈGLE, EN PUR.
 *
 * Logique PURE (zéro React, zéro Supabase). Un record se fête au moment où la série est validée,
 * jamais à la reprise d'une séance, et jamais sur un exercice fait pour la première fois.
 */

interface LiveExercise {
  name: string;
  /** Charge la plus lourde parmi les séries VALIDÉES du jour (`null` : aucune série chargée). */
  bestWeight: number | null;
}

/** Meilleure charge validée du jour, par identité d'exercice. */
export function liveBestByExercise(
  exercises: ReadonlyArray<{
    key: string;
    name: string;
    sets: ReadonlyArray<{ reps: number | null; weight: number | null; completed?: boolean | null }>;
  }>,
): Map<string, LiveExercise> {
  const out = new Map<string, LiveExercise>();
  for (const { key, name, sets } of exercises) {
    let best = out.get(key)?.bestWeight ?? null;
    for (const s of sets) {
      if (!s.completed || !((s.reps ?? 0) > 0) || !((s.weight ?? 0) > 0)) continue;
      best = Math.max(best ?? 0, s.weight!);
    }
    out.set(key, { name: out.get(key)?.name ?? name, bestWeight: best });
  }
  return out;
}

/**
 * Le record qui vient de tomber entre deux états de la séance — au plus UN à la fois. Rien au premier
 * calcul (`previous` nul, reprise d'une séance), rien sans record antérieur.
 */
export function detectSessionRecord(
  previous: ReadonlyMap<string, LiveExercise> | null,
  next: ReadonlyMap<string, LiveExercise>,
  priorRecordByKey: ReadonlyMap<string, number | null | undefined>,
): { key: string; name: string; weight: number } | null {
  if (!previous) return null;
  for (const [key, now] of next) {
    const before = previous.get(key);
    const prior = priorRecordByKey.get(key);
    if (!before || now.bestWeight === null || typeof prior !== "number" || prior <= 0) continue;
    if (now.bestWeight > (before.bestWeight ?? 0) && now.bestWeight > prior) {
      return { key, name: now.name, weight: now.bestWeight };
    }
  }
  return null;
}
