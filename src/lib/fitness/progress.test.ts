import { describe, expect, it } from "vitest";
import { buildProgress, previousTonnageBySession, sessionsSinceStart } from "./progress";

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

  it("une séance restée ouverte ne gonfle pas le temps d'entraînement", () => {
    expect(progress.minutes).toBe(60 * 3 + 240);
  });

  it("une séance se compare à la précédente du MÊME nom", () => {
    const previous = previousTonnageBySession(ALL.slice(1));
    expect(previous.get("c")).toBe(500);
    expect(previous.get("d")).toBe(300);
    expect(previous.has("b")).toBe(false);
  });

  it("sans séance détaillée : rien, jamais une date inventée", () => {
    expect(buildProgress(sessionsSinceStart(ALL.slice(0, 1)))).toMatchObject({
      startDate: null,
      sessions: 0,
      months: [],
    });
  });
});
