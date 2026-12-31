// ============================================================
// Comparaison de la dernière séance aux précédentes (domaine pur).
// Évolution charge / reps / volume / 1RM + records + état global
// (progression / stable / régression), et le constat en phrases.
// Réutilise les primitives de sets.ts (tonnage, 1RM, top set).
// ============================================================

import type { PerformedSet } from "../performedSets";
import { bestEstimated1RM, setsTonnage, topSet } from "../sets";
import type { ComparisonReport, MetricComparison, ProgressState, Trend } from "./types";

export interface SessionLike {
  date: string;
  sets: readonly PerformedSet[];
}

interface SessionSummary {
  topWeight: number | null;
  topReps: number | null;
  volume: number;
  best1RM: number | null;
  setCount: number;
}

function summarize(s: SessionLike): SessionSummary {
  const ts = topSet(s.sets);
  const valid = s.sets.filter((x) => x.reps != null && x.weight != null && (x.reps as number) > 0);
  return {
    topWeight: ts?.weight ?? null,
    topReps: ts?.reps ?? null,
    volume: Math.round(setsTonnage(s.sets)),
    best1RM: bestEstimated1RM(s.sets),
    setCount: valid.length,
  };
}

function pctDelta(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function trendOf(current: number | null, previous: number | null): Trend {
  if (current == null || previous == null) return "none";
  if (current > previous) return "up";
  if (current < previous) return "down";
  return "flat";
}

const METRICS: Array<
  Pick<MetricComparison, "key" | "label"> & { read: (s: SessionSummary) => number | null }
> = [
  { key: "charge", label: "Charge la plus lourde", read: (s) => s.topWeight },
  { key: "reps", label: "Répétitions à cette charge", read: (s) => s.topReps },
  { key: "volume", label: "Total soulevé", read: (s) => s.volume },
  { key: "1rm", label: "1RM estimé", read: (s) => s.best1RM },
];

const RECORDS: Array<{
  read: (s: SessionSummary) => number | null;
  label: (value: number) => string;
}> = [
  { read: (s) => s.topWeight, label: (kg) => `Charge max : ${kg} kg` },
  { read: (s) => s.volume, label: (kg) => `Volume : ${kg} kg` },
  { read: (s) => s.best1RM, label: (kg) => `1RM estimé : ${Math.round(kg)} kg` },
];

/**
 * Construit le rapport de comparaison. `sessions` doit être trié par date
 * croissante (comme useExerciseSetHistory). Si une seule séance existe, l'état
 * est « nouveau » et l'analyse reste renseignée.
 */
export function buildComparison(sessions: ReadonlyArray<SessionLike>): ComparisonReport {
  const summaries = sessions.map(summarize).filter((s) => s.setCount > 0);

  if (summaries.length === 0) {
    return {
      state: "nouveau",
      metrics: [],
      prsBroken: [],
      explanation: "Note tes charges et tes répétitions : l'avis se précise à chaque séance.",
    };
  }

  const current = summaries[summaries.length - 1];
  const previous = summaries.length >= 2 ? summaries[summaries.length - 2] : null;

  const metrics = METRICS.map(({ key, label, read }): MetricComparison => {
    const [now, before] = [read(current), previous && read(previous)];
    return {
      key,
      label,
      current: now,
      previous: before,
      deltaPct: pctDelta(now, before),
      trend: trendOf(now, before),
    };
  });

  // Records battus : comparaison au meilleur historique AVANT la dernière séance.
  const prsBroken = RECORDS.flatMap(({ label, read }) => {
    const best = Math.max(0, ...summaries.slice(0, -1).map((s) => read(s) ?? 0));
    const now = read(current) ?? 0;
    return best > 0 && now > best ? [label(now)] : [];
  });

  const { state, explanation } = classify(current, previous, prsBroken.length > 0);

  return { state, metrics, prsBroken, explanation };
}

function classify(
  current: SessionSummary,
  previous: SessionSummary | null,
  hasPr: boolean,
): { state: ProgressState; explanation: string } {
  if (!previous) {
    return {
      state: "nouveau",
      explanation: "C'est ta première séance : les prochaines se compareront à elle.",
    };
  }

  const w = current.topWeight ?? 0;
  const pw = previous.topWeight ?? 0;
  const vol = current.volume;
  const pvol = previous.volume;
  const orm = current.best1RM ?? 0;
  const porm = previous.best1RM ?? 0;

  const gained = w > pw || vol > pvol || orm > porm;
  const lost = w < pw && vol < pvol && orm <= porm;

  if (hasPr || (gained && vol >= pvol)) {
    // Espace insécable : « +5 » ne se sépare pas de « kg » en fin de ligne.
    const kg = (value: number) => `+${Math.round(value).toLocaleString("fr-FR")}\u00a0kg`;
    const bits: string[] = [];
    if (w > pw) bits.push(`${kg(w - pw)} sur la charge`);
    if (orm > porm) bits.push(`${kg(orm - porm)} de 1RM estimé`);
    if (vol > pvol) bits.push(`${kg(vol - pvol)} soulevés en tout`);
    return {
      state: "progression",
      explanation: `Tu progresses${bits.length > 0 ? ` : ${bits.join(", ")}` : ""}.${hasPr ? " Record battu." : ""}`,
    };
  }

  if (lost) {
    return {
      state: "regression",
      explanation:
        "La dernière séance est en dessous de celle d'avant. Une fois, ce n'est rien : un jour sans, ou un repos trop court. À surveiller si ça se répète.",
    };
  }

  return { state: "stable", explanation: "Rien n'a vraiment bougé depuis la séance d'avant." };
}

/** Moyenne des répétitions du top set sur l'historique (pour le profil). */
export function averageTopReps(sessions: ReadonlyArray<SessionLike>): number | null {
  const reps: number[] = [];
  for (const s of sessions) {
    const ts = topSet(s.sets);
    if (ts?.reps != null && ts.reps > 0) reps.push(ts.reps);
  }
  if (reps.length === 0) return null;
  return Math.round((reps.reduce((a, b) => a + b, 0) / reps.length) * 10) / 10;
}
