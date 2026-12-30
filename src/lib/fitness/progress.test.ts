import { describe, expect, it } from "vitest";
import { buildProgress, sameSessions, sessionsSinceStart } from "./progress";

const session = (id: string, date: string, name: string, weight: number | null, minutes = 60) => ({
  id,
  date,
  name,
  status: "completed",
  discipline: "muscu",
  duration_minutes: minutes,
  created_at: `${date}T18:00:00Z`,
  exercises:
    weight === null
      ? []
      : [
          {
            id: `${id}-e`,
            name: name === "Épaule" ? "Shoulder press" : "Tirage",
            weight: null,
            sets: null,
            reps: null,
            exercise_sets: [{ id: `${id}-s`, set_number: 1, reps: 10, weight, completed: true }],
          },
        ],
});

const ALL = [
  session("avant", "2026-05-01", "Dos", null),
  session("a", "2026-06-16", "Dos", 50),
  session("b", "2026-06-20", "Épaule", 30),
  session("c", "2026-07-02", "Dos", 60),
  session("d", "2026-07-05", "Épaule", 30, 600),
];

describe("progrès depuis le départ", () => {
  const progress = buildProgress(sessionsSinceStart(ALL));

  it("part de la première séance notée en détail", () => {
    expect(progress.startDate).toBe("2026-06-16");
    expect(progress.sessions).toBe(4);
  });

  it("mois par mois, le plus récent d'abord ; un exercice jamais fait n'est pas un record", () => {
    expect(
      progress.months.map((m) => [m.label, m.sessions.length, m.tonnageKg, m.records]),
    ).toEqual([
      ["Juillet", 2, 900, 1],
      ["Juin (dès le 16)", 2, 800, 0],
    ]);
    expect(progress.records).toBe(1);
  });

  it("une séance restée ouverte n'ajoute aucune heure : sa durée est inconnue, et comptée à part", () => {
    expect(progress.minutes).toBe(60 * 3);
    expect(progress.untimed).toBe(1);
  });

  it("sans séance détaillée : rien, jamais une date inventée", () => {
    expect(buildProgress(sessionsSinceStart(ALL.slice(0, 1)))).toMatchObject({
      startDate: null,
      sessions: 0,
      months: [],
    });
  });
});

describe("sameSessions : Épaule se compare à Épaule, jamais à Dos", () => {
  const dos = (n: number) => session(`dos${n}`, `2026-09-${String(n).padStart(2, "0")}`, "Dos", n);
  const twelve = Array.from({ length: 12 }, (_, i) => dos(i + 1));
  const ids = (workouts: Parameters<typeof sameSessions>[0], index: number) =>
    sameSessions(workouts, workouts[index]).map((s) => s.id);

  it("que les séances du même nom, avec leur charge, dans l'ordre du temps", () => {
    expect(sameSessions(ALL, ALL[3])).toEqual([
      { id: "a", date: "2026-06-16", tonnageKg: 500 },
      { id: "c", date: "2026-07-02", tonnageKg: 600 },
    ]);
  });

  it("huit au plus : la dernière montre les sept d'avant", () => {
    expect(ids(twelve, 11)).toEqual([5, 6, 7, 8, 9, 10, 11, 12].map((n) => `dos${n}`));
  });

  it("une ancienne montre aussi ce qui a suivi, sans jamais sortir de la liste", () => {
    expect(ids(twelve, 6)).toEqual([2, 3, 4, 5, 6, 7, 8, 9].map((n) => `dos${n}`));
    expect(ids(twelve, 0)).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `dos${n}`));
  });

  it("la première du nom, ou une séance sans charge : rien à comparer", () => {
    expect(sameSessions([dos(1)], dos(1))).toEqual([]);
    const empty = session("vide", "2026-09-20", "Dos", null);
    expect(sameSessions([...twelve, empty], empty)).toEqual([]);
  });
});
