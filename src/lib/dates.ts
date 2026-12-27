/**
 * Dates LOCALES (fuseau de l'appareil) au format yyyy-MM-dd.
 * Ne jamais utiliser toISOString() pour une date "métier" : il convertit en UTC
 * et décale d'un jour entre minuit et ~2h du matin en France.
 */
export function localDateYMD(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Ajoute (ou retranche) `delta` jours à une date locale yyyy-MM-dd. */
export function addDaysYMD(dateYMD: string, delta: number): string {
  const d = new Date(`${dateYMD}T00:00:00`);
  d.setDate(d.getDate() + delta);
  return localDateYMD(d);
}

/** « Ce matin », « Aujourd'hui », « Hier », « 23 déc. » : la fraîcheur d'une donnée, en un mot. */
export function freshnessLabel(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const day = localDateYMD(at);
  const today = localDateYMD(now);
  if (day === today) return at.getHours() < 12 ? "Ce matin" : "Aujourd'hui";
  if (day === addDaysYMD(today, -1)) return "Hier";
  return at.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/** Lundi de la semaine courante, en date locale. */
export function localWeekStartYMD(d: Date = new Date()): string {
  const copy = new Date(d);
  const day = copy.getDay();
  const diff = copy.getDate() - day + (day === 0 ? -6 : 1);
  copy.setDate(diff);
  return localDateYMD(copy);
}
