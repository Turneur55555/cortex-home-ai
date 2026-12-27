import type { WeighIn } from "@/lib/fitness/weightLog";

/** Ce que partagent les courbes de poids : dates, repères de mois, tracé. */

export const dayTime = (ymd: string) => new Date(`${ymd}T12:00:00`).getTime();

const formatDate = (options: Intl.DateTimeFormatOptions) => (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString("fr-FR", options).replace(/^1 /, "1er ");
export const longDate = formatDate({ day: "numeric", month: "long" });
export const shortDate = formatDate({ day: "numeric", month: "short" });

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

export const linePath =
  (x: (ymd: string) => number, y: (kg: number) => number) => (points: readonly WeighIn[]) =>
    points
      .map(
        (point, i) => `${i ? "L" : "M"}${x(point.date).toFixed(1)} ${y(point.weightKg).toFixed(1)}`,
      )
      .join(" ");
