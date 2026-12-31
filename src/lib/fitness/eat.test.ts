import { describe, expect, it } from "vitest";
import { addDaysYMD } from "@/lib/dates";
import {
  averageDailyEAT,
  computeDailyEAT,
  estimateSessionCalories,
  type WorkoutForEAT,
} from "./eat";

const TODAY = "2026-08-01";
const YESTERDAY = "2026-07-31";

describe("estimateSessionCalories", () => {
  it("returns null when duration is missing or zero (unfinished session)", () => {
    expect(estimateSessionCalories({ date: TODAY, duration_minutes: null }, 70)).toBeNull();
    expect(estimateSessionCalories({ date: TODAY, duration_minutes: 0 }, 70)).toBeNull();
  });

  it("reuses the discipline engine's own estimate when present in metadata", () => {
    const workout: WorkoutForEAT = {
      date: TODAY,
      discipline: "guided",
      duration_minutes: 45,
      metadata: { caloriesEstimate: 310 },
    };
    const estimate = estimateSessionCalories(workout, 70);
    expect(estimate).toEqual({ kcal: 310 });
  });

  it("estimates strength sessions from their duration and their sets (muscu discipline)", () => {
    const workout: WorkoutForEAT = {
      date: TODAY,
      discipline: "muscu",
      duration_minutes: 60,
      exercises: [{ sets: 4, reps: 10, weight: 50 }],
    };
    const estimate = estimateSessionCalories(workout, 70);
    expect(estimate).not.toBeNull();
    expect(estimate!.kcal).toBeGreaterThan(0);
  });

  it("defaults to muscu when discipline is absent (legacy rows)", () => {
    const workout: WorkoutForEAT = {
      date: TODAY,
      duration_minutes: 60,
      exercises: [{ sets: 4, reps: 10, weight: 50 }],
    };
    expect(estimateSessionCalories(workout, 70)).toEqual(
      estimateSessionCalories({ ...workout, discipline: "muscu" }, 70),
    );
  });

  it("estimates non-strength sessions with an explicit moderate intensity, not the volume-derived light default", () => {
    const course: WorkoutForEAT = { date: TODAY, discipline: "course", duration_minutes: 40 };
    const estimate = estimateSessionCalories(course, 70);
    expect(estimate).not.toBeNull();
    // MET modéré (5.0) × 70 kg × (40/60) h = ~233 kcal — nettement au-dessus
    // de ce que donnerait l'intensité "light" (3.5) par défaut (~163 kcal).
    expect(estimate!.kcal).toBeGreaterThan(200);
  });

  it("handles sessions with partial data (no exercises, no metadata) without crashing or producing NaN", () => {
    const workout: WorkoutForEAT = { date: TODAY, discipline: "cardio", duration_minutes: 30 };
    const estimate = estimateSessionCalories(workout, null);
    expect(estimate).not.toBeNull();
    expect(Number.isFinite(estimate!.kcal)).toBe(true);
    expect(Number.isNaN(estimate!.kcal)).toBe(false);
  });

  it("changes the estimate when body weight changes", () => {
    const workout: WorkoutForEAT = { date: TODAY, discipline: "cardio", duration_minutes: 30 };
    const light = estimateSessionCalories(workout, 50);
    const heavy = estimateSessionCalories(workout, 100);
    expect(light!.kcal).toBeLessThan(heavy!.kcal);
  });

  it("never returns NaN for invalid/missing weight — falls back to a conservative default", () => {
    const workout: WorkoutForEAT = { date: TODAY, discipline: "cardio", duration_minutes: 30 };
    const estimate = estimateSessionCalories(workout, NaN);
    expect(estimate).not.toBeNull();
    expect(Number.isNaN(estimate!.kcal)).toBe(false);
  });
});

describe("estimateSessionCalories — musculation : la durée, dans la limite de ses séries", () => {
  const strength = (duration_minutes: number, exercises: WorkoutForEAT["exercises"]) => ({
    date: TODAY,
    discipline: "muscu",
    duration_minutes,
    exercises,
  });
  const kcal = (workout: WorkoutForEAT, weight = 70) =>
    estimateSessionCalories(workout, weight)?.kcal ?? null;
  const ten = [{ sets: 10, reps: 10, weight: 50 }];

  it("ce qui s'affiche sur la séance est ce qui compte dans les besoins de la journée", () => {
    // 53 minutes de pectoraux, 18 séries : 55 kcal d'un côté, 263 de l'autre (31/12/2026).
    const chest = strength(53, [{ sets: 18, reps: 10, weight: 60 }]);
    expect(kcal(chest, 74.5)).toBe(263);
    expect(averageDailyEAT([chest], 74.5, TODAY)).toBe(Math.round(263 / 28));
  });

  it("suit la durée, jamais au-delà de 3 minutes par série faite", () => {
    expect(kcal(strength(15, ten))).toBe(70);
    expect(kcal(strength(30, ten))).toBe(140);
    expect(kcal(strength(240, ten))).toBe(140);
  });

  it("ignore les séries prévues qui n'ont pas été faites", () => {
    const set = (completed: boolean) => ({ reps: 10, weight: 50, completed });
    const some = [{ exercise_sets: [set(true), set(true), set(false), set(false)] }];
    expect(kcal(strength(60, some))).toBe(kcal(strength(60, [{ sets: 2, reps: 10, weight: 50 }])));
  });

  it("la charge n'y change rien, le poids du corps si", () => {
    const heavy = strength(30, [{ sets: 10, reps: 10, weight: 150 }]);
    expect(kcal(heavy)).toBe(kcal(strength(30, ten)));
    expect(kcal(strength(30, ten), 50)).toBeLessThan(kcal(strength(30, ten), 100)!);
  });

  it("aucune série exploitable : rien, plutôt qu'un chiffre inventé", () => {
    const empty = [{ exercise_sets: [{ reps: null, weight: null, completed: true }] }];
    expect(kcal(strength(45, empty))).toBeNull();
    expect(kcal(strength(45, []))).toBeNull();
  });
});

describe("estimateSessionCalories — musculation hybride (blocs course/cardio/HYROX ajoutés à une séance muscu)", () => {
  it("ajoute la dépense des blocs à celle des séries, sans double comptage", () => {
    const strengthOnly: WorkoutForEAT = {
      date: TODAY,
      discipline: "muscu",
      duration_minutes: 60,
      exercises: [{ exercise_sets: [{ reps: 10, weight: 50, completed: true }] }],
    };
    const hybrid: WorkoutForEAT = {
      ...strengthOnly,
      metadata: {
        segments: [{ label: "Course", stats: [], metrics: { duration_s: 600 } }],
      },
    };
    const strengthEstimate = estimateSessionCalories(strengthOnly, 70)!;
    const hybridEstimate = estimateSessionCalories(hybrid, 70)!;
    // Le bloc ajoute sa propre dépense à celle des séries, et ses minutes ne comptent pas deux fois.
    expect(hybridEstimate.kcal).toBeGreaterThan(strengthEstimate.kcal);
  });

  it("ignore les blocs sans durée déclarée — jamais de chiffre inventé", () => {
    const workout: WorkoutForEAT = {
      date: TODAY,
      discipline: "muscu",
      duration_minutes: 60,
      exercises: [{ exercise_sets: [{ reps: 10, weight: 50, completed: true }] }],
      metadata: {
        segments: [{ label: "Sled Push", stats: [], metrics: { charge_kg: 80, distance_m: 50 } }],
      },
    };
    const withoutSegments: WorkoutForEAT = { ...workout, metadata: undefined };
    expect(estimateSessionCalories(workout, 70)!.kcal).toBe(
      estimateSessionCalories(withoutSegments, 70)!.kcal,
    );
  });

  it("compte les blocs même sans aucune série musculation validée", () => {
    const blocksOnly: WorkoutForEAT = {
      date: TODAY,
      discipline: "muscu",
      duration_minutes: 30,
      exercises: [],
      metadata: {
        segments: [{ label: "Course", stats: [], metrics: { duration_s: 900 } }],
      },
    };
    const estimate = estimateSessionCalories(blocksOnly, 70);
    expect(estimate).not.toBeNull();
    expect(estimate!.kcal).toBeGreaterThan(0);
  });
});

describe("computeDailyEAT", () => {
  it("returns 0 kcal when there is no session — never invents activity", () => {
    expect(computeDailyEAT(undefined, 70, TODAY)).toEqual({ kcal: 0 });
    expect(computeDailyEAT([], 70, TODAY)).toEqual({ kcal: 0 });
  });

  it("computes EAT for a single session", () => {
    const workouts: WorkoutForEAT[] = [
      {
        date: TODAY,
        discipline: "muscu",
        duration_minutes: 60,
        exercises: [{ sets: 4, reps: 10, weight: 50 }],
      },
    ];
    const eat = computeDailyEAT(workouts, 70, TODAY);
    expect(eat.kcal).toBeGreaterThan(0);
  });

  it("sums multiple sessions on the same day", () => {
    const workouts: WorkoutForEAT[] = [
      {
        date: TODAY,
        discipline: "muscu",
        duration_minutes: 60,
        exercises: [{ sets: 4, reps: 10, weight: 50 }],
      },
      { date: TODAY, discipline: "cardio", duration_minutes: 30 },
    ];
    const single = computeDailyEAT([workouts[0]], 70, TODAY);
    const both = computeDailyEAT(workouts, 70, TODAY);
    expect(both.kcal).toBeGreaterThan(single.kcal);
  });

  it("ignores sessions with partial/invalid data without throwing, still counting valid ones", () => {
    const workouts: WorkoutForEAT[] = [
      { date: TODAY, discipline: "muscu", duration_minutes: null }, // séance non terminée
      {
        date: TODAY,
        discipline: "muscu",
        duration_minutes: 45,
        exercises: [{ sets: 3, reps: 8, weight: 40 }],
      },
    ];
    const eat = computeDailyEAT(workouts, 70, TODAY);
    expect(eat.kcal).toBeGreaterThan(0);
    expect(Number.isNaN(eat.kcal)).toBe(false);
  });

  it("only counts sessions matching the requested date, not other dates", () => {
    const workouts: WorkoutForEAT[] = [
      {
        date: YESTERDAY,
        discipline: "muscu",
        duration_minutes: 60,
        exercises: [{ sets: 4, reps: 10, weight: 50 }],
      },
      { date: TODAY, discipline: "cardio", duration_minutes: 30 },
    ];
    const today = computeDailyEAT(workouts, 70, TODAY);
    const yesterday = computeDailyEAT(workouts, 70, YESTERDAY);
    expect(today.kcal).not.toBe(yesterday.kcal);
  });
});

describe("averageDailyEAT — le sport moyen, pour dire combien manger", () => {
  const strength = (date: string, minutes: number, sets: number) => ({
    date,
    discipline: "muscu",
    duration_minutes: minutes,
    exercises: [{ exercise_sets: Array.from({ length: sets }, () => ({ reps: 10, weight: 60 })) }],
  });

  it("ne tombe pas à zéro un jour de repos", () => {
    const month = Array.from({ length: 16 }, (_, i) =>
      strength(addDaysYMD("2026-12-24", -i), 60, 22),
    );
    // 16 séances × 4 MET nets × 70 kg × 1 h, sur 28 jours.
    expect(averageDailyEAT(month, 70, "2026-12-25")).toBe(160);
  });

  it("une séance restée ouverte 10 h compte au plus 3 minutes par série", () => {
    const open = averageDailyEAT([strength("2026-12-23", 600, 20)], 70, "2026-12-25");
    expect(open).toBe(averageDailyEAT([strength("2026-12-23", 60, 20)], 70, "2026-12-25"));
  });

  it("ignore ce qui sort des 28 jours, et le futur", () => {
    const outside = [strength("2026-11-20", 60, 20), strength("2026-12-30", 60, 20)];
    expect(averageDailyEAT(outside, 70, "2026-12-25")).toBe(0);
  });
});
