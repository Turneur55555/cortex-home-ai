// La page Progrès : tout l'entraînement depuis le départ de la carte, mois par mois — zéro React.

import { STRENGTH_FLOOR_DATE } from "@/lib/fitness/rpg/strengthGroups";
import { computeRecordsBySession, type WorkoutLike } from "./chronicles";
import { plausibleDurationMinutes } from "./sessionDuration";
import { workoutTonnage } from "./strength";

const isMuscu = (w: { discipline?: string | null }) => (w.discipline ?? "muscu") === "muscu";

/**
 * Séances terminées depuis le départ, la plus récente d'abord. Le départ est la première séance
 * notée EN DÉTAIL (16/06/2026) : avant, il n'y a que des durées, sans exercice ni charge.
 */
export function sessionsSinceStart<W extends WorkoutLike & { status?: string | null }>(
  workouts: readonly W[],
): W[] {
  const completed = workouts.filter(
    (w) => w.date >= STRENGTH_FLOOR_DATE && (w.status ?? "completed") === "completed",
  );
  const start = completed
    .filter((w) => (w.exercises?.length ?? 0) > 0)
    .reduce<string | null>((min, w) => (min === null || w.date < min ? w.date : min), null);
  if (start === null) return [];
  return completed
    .filter((w) => w.date >= start)
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || (b.created_at ?? "").localeCompare(a.created_at ?? ""),
    );
}

export interface ProgressMonth<W> {
  /** « 2026-12 » */
  key: string;
  label: string;
  sessions: W[];
  tonnageKg: number;
  records: number;
}

export interface Progress<W> {
  startDate: string | null;
  sessions: number;
  tonnageKg: number;
  records: number;
  /** Le temps des séances dont la durée est connue, et combien ne le sont pas (`sessionDuration.ts`). */
  minutes: number;
  untimed: number;
  months: ProgressMonth<W>[];
  /** Records battus par séance (un exercice jamais fait n'est pas un record). */
  recordsBySession: Map<string, number>;
}

function monthLabel(key: string, startDate: string): string {
  const name = new Date(`${key}-15T12:00:00`).toLocaleDateString("fr-FR", { month: "long" });
  const label = name.charAt(0).toLocaleUpperCase("fr-FR") + name.slice(1);
  const firstDay = Number(startDate.slice(8));
  return startDate.startsWith(key) && firstDay > 1 ? `${label} (dès le ${firstDay})` : label;
}

/** `sessions` : la sortie de `sessionsSinceStart` (triée, la plus récente d'abord). */
export function buildProgress<W extends WorkoutLike>(sessions: readonly W[]): Progress<W> {
  const recordsBySession = new Map(
    [...computeRecordsBySession(sessions.filter(isMuscu))].map(([id, records]) => [
      id,
      records.filter((record) => !record.isNew).length,
    ]),
  );
  const startDate = sessions.at(-1)?.date ?? null;
  const months: ProgressMonth<W>[] = [];
  let minutes = 0;
  let untimed = 0;
  for (const session of sessions) {
    const key = session.date.slice(0, 7);
    let month = months.at(-1);
    if (month?.key !== key) {
      month = { key, label: monthLabel(key, startDate!), sessions: [], tonnageKg: 0, records: 0 };
      months.push(month);
    }
    month.sessions.push(session);
    if (isMuscu(session)) month.tonnageKg += workoutTonnage(session.exercises ?? []);
    month.records += recordsBySession.get(session.id) ?? 0;
    // Une séance restée ouverte n'a pas duré quatre heures : on ne sait pas combien elle a duré.
    const known = plausibleDurationMinutes(session.duration_minutes);
    if (known === null) untimed += 1;
    else minutes += known;
  }
  const total = (field: "tonnageKg" | "records") =>
    months.reduce((sum, month) => sum + month[field], 0);
  return {
    startDate,
    sessions: sessions.length,
    tonnageKg: total("tonnageKg"),
    records: total("records"),
    minutes,
    untimed,
    months,
    recordsBySession,
  };
}

export interface SameSession {
  id: string;
  date: string;
  tonnageKg: number;
}

/**
 * Les séances du même nom autour de celle-ci, la plus ancienne d'abord : Épaule se compare à Épaule,
 * jamais à Dos. Elle est toujours dans la liste, avec deux séances d'après au plus. Une seule séance de
 * ce nom, ou aucune charge : rien à comparer.
 */
export function sameSessions(
  workouts: readonly WorkoutLike[],
  workout: WorkoutLike,
  limit = 8,
): SameSession[] {
  const nameOf = (w: WorkoutLike) => w.name.trim().toLocaleLowerCase("fr-FR");
  const all = workouts
    .filter((w) => isMuscu(w) && nameOf(w) === nameOf(workout))
    .map((w) => ({
      id: w.id,
      date: w.date,
      at: w.created_at ?? "",
      tonnageKg: Math.round(workoutTonnage(w.exercises ?? [])),
    }))
    .filter((w) => w.tonnageKg > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
  const index = all.findIndex((w) => w.id === workout.id);
  if (index < 0 || all.length < 2) return [];
  const start = Math.max(0, Math.min(all.length - limit, index - (limit - 3)));
  return all
    .slice(start, start + limit)
    .map(({ id, date, tonnageKg }) => ({ id, date, tonnageKg }));
}

/** « 45 min », « 12 h », « 12 h 05 ». */
export function formatDuration(minutes: number): string {
  if (!minutes || minutes <= 0) return "0 min";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}
