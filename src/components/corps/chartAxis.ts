import type { WeighIn } from "@/lib/fitness/weightLog";

/** Ce que partagent les courbes de poids : dates, repères de mois, tracé. */

export const dayTime = (ymd: string) => new Date(`${ymd}T12:00:00`).getTime();

const formatDate = (options: Intl.DateTimeFormatOptions) => (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString("fr-FR", options).replace(/^1 /, "1er ");
export const longDate = formatDate({ day: "numeric", month: "long" });
export const shortDate = formatDate({ day: "numeric", month: "short" });
export const monthLong = formatDate({ month: "long" });

/** Cinq repères de mois au plus : au-delà, les libellés se touchent sur un iPhone. */
export function monthTicks(from: string, to: string): Array<{ date: string; label: string }> {
  const ticks = [];
  const cursor = new Date(`${from.slice(0, 7)}-01T12:00:00`);
  for (;;) {
    cursor.setMonth(cursor.getMonth() + 1);
    if (cursor.getTime() > dayTime(to)) break;
    ticks.push({
      date: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-01`,
      label: cursor.toLocaleDateString("fr-FR", { month: "short" }),
    });
  }
  const every = Math.max(1, Math.ceil(ticks.length / 5));
  return ticks.filter((_, index) => index % every === 0);
}

const STEPS = [0.5, 1, 2, 4, 5, 10, 20];
/** Deux repères de poids plus serrés que ça se gênent. */
const MIN_STEP_HEIGHT = 27;

/** Place chaque date et chaque poids dans un cadre, avec une marge et des repères ronds. */
export function weightPlot(
  frame: { left: number; right: number; top: number; bottom: number; dates: number },
  weights: readonly number[],
  from: string,
  today: string,
) {
  const lightest = Math.min(...weights);
  const heaviest = Math.max(...weights);
  const margin = Math.max(0.4, (heaviest - lightest) * 0.12);
  const low = lightest - margin;
  const high = heaviest + margin;
  const { left, right, top, bottom } = frame;
  const heightOf = (kg: number) => (kg / (high - low)) * (bottom - top);
  const step = STEPS.find((size) => heightOf(size) >= MIN_STEP_HEIGHT) ?? 50;
  const grid: number[] = [];
  for (let value = Math.ceil(low / step) * step; value <= high; value += step) grid.push(value);

  const start = dayTime(from);
  return {
    ...frame,
    from,
    today,
    grid,
    x: (ymd: string) => left + ((dayTime(ymd) - start) / (dayTime(today) - start)) * (right - left),
    y: (kg: number) => bottom - heightOf(kg - low),
  };
}

export type WeightPlot = ReturnType<typeof weightPlot>;

export const linePath =
  (x: (ymd: string) => number, y: (kg: number) => number) => (points: readonly WeighIn[]) =>
    points
      .map(
        (point, i) => `${i ? "L" : "M"}${x(point.date).toFixed(1)} ${y(point.weightKg).toFixed(1)}`,
      )
      .join(" ");
