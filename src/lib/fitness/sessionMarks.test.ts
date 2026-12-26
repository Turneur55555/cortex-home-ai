import { describe, expect, it } from "vitest";
import type { SourceWorkout } from "@/lib/fitness/doneSession";
import { sessionMarks } from "@/lib/fitness/sessionMarks";
import { indexExerciseHistory } from "@/lib/fitness/startingSets";

type Set = [reps: number, weight: number | null];

/** Des séances, de la plus ancienne à la plus récente : pour chacune, ses exercices. */
const history = (...sessions: Record<string, Set[]>[]) =>
  indexExerciseHistory(
    sessions.map(
      (exercises, day): SourceWorkout => ({
        id: `w${day}`,
        date: `2026-12-${String(day + 1).padStart(2, "0")}`,
        name: "Dos",
        status: "completed",
        exercises: Object.entries(exercises).map(([name, sets], position) => ({
          name,
          position,
          exercise_sets: sets.map(([reps, weight], i) => ({
            set_number: i + 1,
            reps,
            weight,
            completed: true,
          })),
        })),
      }),
    ),
  );
const planned = (exercises: Record<string, Set[]>) =>
  Object.entries(exercises).map(([name, sets]) => ({
    key: name,
    name,
    sets: sets.map(([reps, weight]) => ({ reps, weight })),
  }));
const times = <T>(n: number, value: T) => Array.from({ length: n }, () => value);

const VERTICAL: Set[] = [
  [10, 70],
  [10, 70],
  [10, 70],
];

describe("sessionMarks", () => {
  it("un exercice bloqué depuis trois séances : une répétition de plus, même charge", () => {
    const session = { "Tirage vertical": VERTICAL };
    expect(sessionMarks(planned(session), history(...times(3, session)))).toEqual([
      {
        key: "Tirage vertical",
        name: "Tirage vertical",
        setIndex: 0,
        weight: 70,
        fromReps: 10,
        toReps: 11,
        streak: 3,
      },
    ]);
    expect(sessionMarks(planned(session), history(...times(2, session)))).toEqual([]);
  });

  it("une marque passée la dernière fois : on laisse consolider", () => {
    const session = { "Tirage vertical": VERTICAL };
    const beaten = { "Tirage vertical": [[11, 70], ...VERTICAL.slice(1)] as Set[] };
    expect(sessionMarks(planned(beaten), history(...times(5, session), beaten))).toEqual([]);
  });

  it("une série de moins ne cache pas la stagnation", () => {
    const short = { "Tirage vertical": VERTICAL.slice(0, 2) };
    const session = { "Tirage vertical": VERTICAL };
    expect(sessionMarks(planned(session), history(session, short, session))[0].streak).toBe(3);
  });

  it("trois au plus, les exercices chargés d'abord, dans l'ordre de la séance", () => {
    const session: Record<string, Set[]> = {
      Tractions: [[10, 0]],
      A: [[10, 80]],
      B: [[10, 70]],
      C: [[10, 30]],
      D: [[10, 20]],
    };
    const marks = sessionMarks(planned(session), history(...times(4, session)));
    expect(marks.map((m) => m.name)).toEqual(["A", "B", "C"]);
  });

  it("le poids du corps complète s'il reste de la place", () => {
    const session: Record<string, Set[]> = { Tractions: [[10, 0]], A: [[10, 80]] };
    const marks = sessionMarks(planned(session), history(...times(4, session)));
    expect(marks.map((m) => m.name)).toEqual(["Tractions", "A"]);
  });

  it("vise la série la plus lourde, pas la première", () => {
    const pyramid: Record<string, Set[]> = {
      A: [
        [10, 10],
        [10, 12.5],
      ],
    };
    expect(sessionMarks(planned(pyramid), history(...times(3, pyramid)))[0]).toMatchObject({
      setIndex: 1,
      weight: 12.5,
    });
  });

  it("un modèle déjà réglé plus haut est déjà un objectif ; sans historique, rien", () => {
    const past = history(...times(4, { A: [[10, 80]] as Set[] }));
    expect(sessionMarks(planned({ A: [[10, 82.5]] }), past)).toEqual([]);
    expect(sessionMarks(planned({ B: [[10, 80]] }), past)).toEqual([]);
  });
});
