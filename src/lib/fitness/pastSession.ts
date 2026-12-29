/**
 * Ce qu'on sait d'une séance qui n'est pas de la musculation : un cours de Lagree, ou l'une des
 * anciennes séances de cardio, de HYROX ou de course. Lecture seule, zéro React : on montre ce qui a
 * été noté, jamais une valeur par défaut. Sert aussi aux blocs que quelques séances de musculation
 * portaient (août 2026).
 */

interface Fact {
  label: string;
  value: string;
}

interface PastBlock {
  label: string;
  /** Combien de fois le bloc a été fait. */
  times: number;
  /** Une ligne par passage qui a été décrit : « 40 m, 48 kg ». */
  lines: string[];
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** « Modérée à élevée », « 300 kcal estimées » : seulement ce que la séance porte. */
export function pastSessionFacts(metadata: unknown): Fact[] {
  const { activity, intensityLabel, intensity, caloriesEstimate } = record(metadata);
  const facts: Array<Fact | null> = [
    text(activity) ? { label: "Activité", value: text(activity)! } : null,
    text(intensityLabel) || text(intensity)
      ? { label: "Intensité", value: (text(intensityLabel) ?? text(intensity))! }
      : null,
    typeof caloriesEstimate === "number" && caloriesEstimate > 0
      ? { label: "Dépense estimée", value: `${Math.round(caloriesEstimate)} kcal` }
      : null,
  ];
  return facts.filter((fact): fact is Fact => fact !== null);
}

/** Les blocs d'une séance, regroupés par nom, dans l'ordre où ils ont été faits. */
export function pastSessionBlocks(metadata: unknown): PastBlock[] {
  const raw = record(metadata).segments;
  if (!Array.isArray(raw)) return [];
  const blocks = new Map<string, PastBlock>();
  for (const entry of raw) {
    const label = text(record(entry).label);
    if (!label) continue;
    const stats = record(entry).stats;
    const line = (Array.isArray(stats) ? stats : [])
      .map(record)
      .filter((stat) => stat.label !== "Statut" && text(stat.value))
      .map((stat) => text(stat.value))
      .join(", ");
    const block = blocks.get(label) ?? { label, times: 0, lines: [] };
    block.times += 1;
    if (line) block.lines.push(line);
    blocks.set(label, block);
  }
  return [...blocks.values()];
}
