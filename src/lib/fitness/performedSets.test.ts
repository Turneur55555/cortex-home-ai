import { describe, expect, it } from "vitest";
import { computePRs } from "@/utils/fitness/exercise-stats";
import { computeFamilyWork } from "./chronicles";
import { minutesPerSet } from "./coachCards";
import { estimateSessionCalories } from "./eat";
import { heaviestSet, performedSets } from "./performedSets";
import { usualPace } from "./program";
import { computeRecentExercises } from "./recentExercises";
import { buildPlayerCard } from "./rpg/playerCard";
import { buildSessionRecap } from "./rpg/sessionRecap";
import { indexExerciseHistory } from "./startingSets";
import { workoutTonnage } from "./strength";
import { buildGroups } from "./workoutGrouping";
import { workoutToTemplateSeed } from "./workoutTemplates";

const nothing = { sets: null, reps: null, weight: null };
const set = (set_number: number, reps: number | null, weight: number | null, more = {}) => ({
  id: `s${set_number}-${reps}-${weight}`,
  set_number,
  reps,
  weight,
  duration_seconds: null,
  completed: true,
  ...more,
});

describe("les séries faites d'un exercice", () => {
  it("ce sont ses séries cochées, dans l'ordre", () => {
    const exercise_sets = [set(2, 8, 62.5), set(1, 10, 60), set(3, 6, 65, { completed: false })];
    expect(performedSets({ ...nothing, exercise_sets })).toEqual([
      { reps: 10, weight: 60 },
      { reps: 8, weight: 62.5 },
    ]);
  });

  it("une série au temps vaut une répétition, tenue ses secondes", () => {
    const exercise_sets = [set(1, 1, 24, { duration_seconds: 60 })];
    expect(performedSets({ exercise_sets })).toEqual([
      { reps: 1, duration_seconds: 60, weight: 24 },
    ]);
  });

  it("au poids du corps, 0 est une charge ; vide, elle n'a pas été notée", () => {
    const exercise_sets = [set(1, 12, 0), set(2, 10, null)];
    expect(performedSets({ exercise_sets }).map(({ weight }) => weight)).toEqual([0, null]);
  });

  it("une série sans répétitions, ou à une charge impossible, n'a pas été faite", () => {
    const exercise_sets = [set(1, 0, 50), set(2, null, 50), set(3, 10, -5)];
    expect(performedSets({ exercise_sets })).toEqual([]);
  });

  it("une charge arrivée en texte se lit en chiffres", () => {
    const exercise_sets = [{ ...set(1, 10, null), weight: "22.5" }];
    expect(performedSets({ exercise_sets })).toEqual([{ reps: 10, weight: 22.5 }]);
  });

  it("notées en résumé, elles y sont toutes ; sans leur nombre, il y en a une", () => {
    expect(performedSets({ sets: 3, reps: 10, weight: 85 })).toHaveLength(3);
    expect(performedSets({ sets: null, reps: 10, weight: 80 })).toEqual([{ reps: 10, weight: 80 }]);
  });

  it("sans charge, les répétitions restent des répétitions", () => {
    // « Bear, Pikes, Crunches lent », Lagree du 16/06/2026 : lu à l'envers, c'était un record à 8 kg.
    expect(performedSets({ sets: 1, reps: 8, weight: null })).toEqual([{ reps: 8, weight: null }]);
  });

  it("prévu, jamais fait : aucune série", () => {
    expect(performedSets({ ...nothing, exercise_sets: [] })).toEqual([]);
    const planned = [set(1, 10, 50, { completed: false })];
    expect(performedSets({ sets: 3, reps: 10, weight: 50, exercise_sets: planned })).toEqual([]);
  });

  it("la série de référence est la plus lourde, puis la plus longue", () => {
    expect(heaviestSet([])).toBeNull();
    const sets = [
      { reps: 12, weight: 60 },
      { reps: 6, weight: 70 },
      { reps: 8, weight: 70 },
    ];
    expect(heaviestSet(sets)).toEqual({ reps: 8, weight: 70 });
  });
});

describe("une séance compte pareil partout (31/12/2026 : 23, 17, 12 ou 3 séries selon l'écran)", () => {
  const row = (id: string, name: string, more: object) => ({
    id,
    workout_id: "w1",
    name,
    position: 0,
    image_path: null,
    exercise_reference_id: null,
    muscle_groups: null,
    ...nothing,
    exercise_sets: [] as ReturnType<typeof set>[],
    ...more,
  });
  // Toutes les formes qu'une ligne a prises en base, une par exercice.
  const exercises = [
    row("e1", "Développé militaire", { exercise_sets: [set(1, 10, 50), set(2, 10, 50)] }),
    row("e2", "Rowing barre", { sets: 3, reps: 10, weight: 70 }),
    row("e3", "Mollets debout", { reps: 10, weight: 90 }),
    row("e4", "Crunch", { reps: 10, weight: 0 }),
    row("e5", "Curl inversé haltères", {}),
    row("e6", "Développé couché", { exercise_sets: [set(1, 8, 70, { completed: false })] }),
  ];
  const workout = {
    id: "w1",
    name: "Corps entier",
    date: "2026-11-12",
    created_at: "2026-11-12T10:00:00Z",
    status: "completed",
    discipline: "muscu",
    duration_minutes: 28,
    gym_location: "Maison",
    exercises,
  };
  const SETS = 7;
  const KILOS = 2 * 500 + 3 * 700 + 900;
  const sum = (values: Iterable<number>) => [...values].reduce((a, b) => a + b, 0);

  it("les séries", () => {
    const card = buildPlayerCard({
      workouts: [workout],
      exercises,
      sets: exercises.flatMap((exercise) =>
        exercise.exercise_sets.map((s) => ({ ...s, exercise_id: exercise.id })),
      ),
      categoryByReferenceId: new Map(),
      todayDate: "2026-11-12",
    });
    const history = indexExerciseHistory([workout]);
    expect({
      page: sum(buildGroups(exercises).map((group) => group.totalSeries)),
      familles: sum(computeFamilyWork([workout]).map((family) => family.sets)),
      bilan: buildSessionRecap(exercises).totalSets,
      modele: sum(workoutToTemplateSeed(exercises).map((seed) => seed.default_sets ?? 0)),
      recents: sum(computeRecentExercises([workout]).map((recent) => recent.lastSets ?? 0)),
      historique: sum([...history.values()].map(([past]) => past.sets.length)),
      carte: sum(Object.values(card.stats).map((stat) => stat.gauge)),
      coach: 28 / minutesPerSet([workout], new Date("2026-11-12T18:00:00")),
      rythme: 28 / usualPace([workout], "Corps entier")!,
      // 7 séries occupent au plus 21 des 28 minutes.
      calories: estimateSessionCalories(workout, 60)!.kcal / 12,
    }).toEqual({
      page: SETS,
      familles: SETS,
      bilan: SETS,
      modele: SETS,
      recents: SETS,
      historique: SETS,
      carte: SETS,
      coach: SETS,
      rythme: SETS,
      calories: SETS,
    });
  });

  it("les kilos et les exercices", () => {
    expect(workoutTonnage(exercises)).toBe(KILOS);
    expect(sum(buildGroups(exercises).map((group) => group.volume))).toBe(KILOS);
    expect(sum(computeFamilyWork([workout]).map((family) => family.volume))).toBe(KILOS);
    expect(buildSessionRecap(exercises)).toMatchObject({ totalVolumeKg: KILOS });
    // Prévus et laissés de côté, le curl et le développé couché n'y sont pas.
    expect(buildGroups(exercises)).toHaveLength(4);
    expect(computePRs([workout]).prByName.size).toBe(3);
  });
});
