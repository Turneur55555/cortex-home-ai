import { describe, expect, it } from "vitest";
import { addDaysYMD } from "@/lib/dates";
import { buildCourseMetadata, COURSES } from "./courses";
import type { ReportPlanRow } from "./weeklyReport";
import {
  buildWeekBoard,
  buildWeekBook,
  MAX_BARS_SHOWN,
  monthTicks,
  resolveWeek,
  visibleBars,
  type BoardWorkout,
} from "./weekBoard";

// Jeudi 15/10/2026 ; la semaine en cours commence le lundi 12/10.
const TODAY = "2026-10-15";
const CURRENT = "2026-10-12";
const monday = (weeksBefore: number) => addDaysYMD(CURRENT, -7 * weeksBefore);
const day = (weeksBefore: number, offset: number) => addDaysYMD(monday(weeksBefore), offset);

let seq = 0;
/** Une séance : `[exercice, charge, séries]`, dix répétitions par série. */
function muscu(
  date: string,
  exercises: Array<[name: string, weight: number | null, sets?: number]>,
  extra: Partial<BoardWorkout> = {},
): BoardWorkout {
  seq += 1;
  return {
    id: `w${seq}`,
    date,
    name: "Séance",
    status: "completed",
    discipline: "muscu",
    created_at: `${date}T10:00:00Z`,
    duration_minutes: 30,
    exercises: exercises.map(([name, weight, sets = 1], e) => ({
      id: `w${seq}-${e}`,
      name,
      weight: null,
      sets: null,
      reps: null,
      exercise_sets: Array.from({ length: sets }, (_, i) => ({
        id: `w${seq}-${e}-${i}`,
        set_number: i + 1,
        reps: 10,
        weight,
        completed: true,
      })),
    })),
    ...extra,
  };
}

const lagree = (date: string, extra: Partial<BoardWorkout> = {}) =>
  muscu(date, [], {
    name: "Lagree",
    discipline: "guided",
    duration_minutes: 50,
    metadata: buildCourseMetadata(COURSES.lagree),
    ...extra,
  });

const DOS = "Tirage vertical poignée serrée";
const PECS = "Chest press";

const plan = (...trainingDays: number[]): ReportPlanRow[] =>
  [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
    id: `p${dayOfWeek}`,
    day_of_week: dayOfWeek,
    kind: trainingDays.includes(dayOfWeek) ? "muscles" : "rest",
    muscle_groups: trainingDays.includes(dayOfWeek) ? ["dos"] : [],
    template_id: null,
    updated_at: "2026-10-01T08:00:00Z",
  }));

const book = (workouts: BoardWorkout[], planRows: ReportPlanRow[] = []) =>
  buildWeekBook({ workouts, planRows, today: TODAY });
const board = (workouts: BoardWorkout[], weekStart: string, planRows: ReportPlanRow[] = []) =>
  buildWeekBoard(book(workouts, planRows), weekStart);

describe("le livre des semaines", () => {
  it("une barre par semaine depuis la première séance notée, semaines vides comprises", () => {
    const { bars } = book([
      muscu(day(3, 1), [[DOS, 50, 2]]),
      muscu(day(1, 0), [[DOS, 60]]),
      muscu(day(0, 2), [[DOS, 60]]),
    ]);
    expect(bars).toEqual([
      { weekStart: monday(3), tonnageKg: 1000, records: 0 },
      { weekStart: monday(2), tonnageKg: 0, records: 0 },
      { weekStart: monday(1), tonnageKg: 600, records: 1 },
      { weekStart: monday(0), tonnageKg: 600, records: 0 },
    ]);
  });

  it("s'ouvre sur la semaine en cours si elle a une séance, un cours suffit", () => {
    expect(book([muscu(day(1, 0), [[DOS, 50]]), lagree(day(0, 0))]).defaultWeek).toBe(CURRENT);
  });

  it("sinon sur la dernière semaine travaillée", () => {
    expect(book([muscu(day(2, 0), [[DOS, 50]])]).defaultWeek).toBe(monday(2));
  });

  it("aucune séance : la semaine en cours, vide, sans planter", () => {
    const empty = book([]);
    expect(empty.bars).toEqual([{ weekStart: CURRENT, tonnageKg: 0, records: 0 }]);
    expect(empty.defaultWeek).toBe(CURRENT);
    expect(empty.overall.families.every((family) => family.heat === 0)).toBe(true);
  });

  it("une semaine demandée qui n'existe pas retombe sur celle d'ouverture", () => {
    const current = book([muscu(day(2, 0), [[DOS, 50]]), muscu(day(0, 0), [[DOS, 50]])]);
    expect(resolveWeek(current, monday(2))).toBe(monday(2));
    for (const wrong of [undefined, "", "hier", day(1, 1), monday(9), monday(-1)]) {
      expect(resolveWeek(current, wrong), String(wrong)).toBe(CURRENT);
    }
  });

  it("depuis le départ : la couleur dit la charge moyenne d'une semaine travaillée", () => {
    const { overall } = book([
      muscu(day(3, 0), [[DOS, 300, 2]]), // 6 t
      muscu(day(1, 0), [[DOS, 100, 2]]), // 2 t
    ]);
    expect(overall.trainedWeeks).toBe(2);
    expect(overall.sets).toBe(4);
    expect(overall.progress.tonnageKg).toBe(8000);
    expect(overall.families.find((f) => f.id === "dos")).toMatchObject({ volume: 8000, heat: 3 });
  });
});

describe("une semaine", () => {
  it("les paliers de couleur : 0, moins de 2 t, 4 t, 7 t", () => {
    const heatFor = (kg: number) =>
      board([muscu(day(1, 0), [[DOS, kg / 10]])], monday(1)).families.find((f) => f.id === "dos")!
        .heat;
    expect([100, 1999, 2000, 3999, 4000, 6999, 7000].map(heatFor)).toEqual([1, 1, 2, 2, 3, 3, 4]);
    const [, pecs] = board([muscu(day(1, 0), [[DOS, 50]])], monday(1)).families;
    expect(pecs).toMatchObject({ name: "Pecs", volume: 0, heat: 0 });
  });

  it("des séries sans charge sont du travail : la famille reste allumée", () => {
    const { families } = board([muscu(day(1, 0), [["Crunch au sol", null, 3]])], monday(1));
    expect(families.find((f) => f.id === "tronc")).toMatchObject({ volume: 0, sets: 3, heat: 1 });
  });

  it("sept jours, la séance nommée par sa famille principale, le cours à côté", () => {
    const { days } = board(
      [
        muscu(day(1, 0), [
          [DOS, 60, 3],
          ["Bayesian Curl", 10],
        ]),
        lagree(day(1, 0)),
        muscu(day(1, 2), [[PECS, 50]]),
        lagree(day(1, 4)),
      ],
      monday(1),
    );
    expect(days.map((d) => d.initial).join("")).toBe("LMMJVSD");
    expect(days.map((d) => d.sessions.map((s) => s.label))).toEqual([
      ["Dos", "Lagree"],
      [],
      ["Pecs"],
      [],
      ["Lagree"],
      [],
      [],
    ]);
    expect(days[0].tonnageKg).toBe(1900);
  });

  it("deux séances le même jour : la plus lourde d'abord, le jour porte la somme", () => {
    const { days } = board(
      [muscu(day(1, 0), [[PECS, 20]]), muscu(day(1, 0), [[DOS, 90]])],
      monday(1),
    );
    expect(days[0].sessions.map((s) => s.label)).toEqual(["Dos", "Pecs"]);
    expect(days[0].tonnageKg).toBe(1100);
  });

  it("une séance sans exercice ni cours connu garde un nom honnête", () => {
    const { days } = board(
      [
        muscu(day(2, 0), [[DOS, 50]]),
        muscu(day(1, 0), [], { name: "  " }),
        muscu(day(1, 1), [], { discipline: "hyrox", name: "Samedi" }),
        muscu(day(1, 2), [], { discipline: "guided", name: "Pilates Lagree" }),
        muscu(day(1, 3), [], { discipline: "guided", name: "Yoga" }),
      ],
      monday(1),
    );
    expect(days.slice(0, 4).map((d) => d.sessions[0].label)).toEqual([
      "Séance",
      "HYROX",
      "Lagree",
      "Cours",
    ]);
    expect(days[0].sessions[0].name).toBe("Séance");
  });

  it("que des cours : pas de rapport de musculation, mais les jours sont là", () => {
    const week = board([muscu(day(2, 0), [[DOS, 50]]), lagree(day(1, 1))], monday(1));
    expect(week.report).toBeNull();
    expect(week.days[1].sessions[0]).toMatchObject({
      label: "Lagree",
      isMuscu: false,
      minutes: 50,
    });
  });

  it("la semaine en cours : aujourd'hui, demain, et le plan tenu", () => {
    const week = board([muscu(day(0, 0), [[DOS, 50]])], CURRENT, plan(1, 2, 4, 5));
    expect(week.isCurrent).toBe(true);
    expect(week.days.map((d) => d.when)).toEqual([
      "past",
      "past",
      "past",
      "today",
      "future",
      "future",
      "future",
    ]);
    expect(week.plan).toEqual({ done: 1, planned: 4 });
  });

  it("une semaine passée n'est jamais jugée sur le plan d'aujourd'hui", () => {
    expect(board([muscu(day(1, 0), [[DOS, 50]])], monday(1), plan(1, 2)).plan).toBeNull();
    expect(board([muscu(day(0, 0), [[DOS, 50]])], CURRENT).plan).toBeNull();
  });

  it("l'année est dite quand ce n'est pas celle d'aujourd'hui", () => {
    const old = buildWeekBook({
      workouts: [muscu("2026-12-15", [[DOS, 50]])],
      planRows: [],
      today: "2027-01-06",
    });
    expect(buildWeekBoard(old, "2026-12-14").range).toBe("14 au 20 décembre 2026");
    expect(buildWeekBoard(old, "2026-12-28").range).toBe("28 décembre au 3 janvier");
    expect(buildWeekBoard(old, "2027-01-04").range).toBe("4 au 10 janvier");
  });
});

describe("les barres à l'écran", () => {
  const bars = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      weekStart: monday(count - 1 - i),
      tonnageKg: 0,
      records: 0,
    }));

  it("toutes tant qu'elles tiennent", () => {
    expect(visibleBars(bars(MAX_BARS_SHOWN), CURRENT)).toHaveLength(MAX_BARS_SHOWN);
  });

  it("au-delà, une fenêtre qui finit aujourd'hui et recule jusqu'à la semaine choisie", () => {
    const all = bars(50);
    const latest = visibleBars(all, CURRENT);
    expect(latest).toHaveLength(MAX_BARS_SHOWN);
    expect(latest.at(-1)!.weekStart).toBe(CURRENT);
    const older = visibleBars(all, monday(40));
    expect(older).toHaveLength(MAX_BARS_SHOWN);
    expect(older[2].weekStart).toBe(monday(40));
    expect(visibleBars(all, all[0].weekStart)[0]).toEqual(all[0]);
  });

  it("un mois par repère, jamais deux collés", () => {
    // Douze semaines : la première est la seule de juillet, son mot chevaucherait « août ».
    expect(monthTicks(bars(12)).map((t) => t.label)).toEqual(["août", "sept.", "oct."]);
    expect(monthTicks(bars(13)).map((t) => t.label)).toEqual(["juil.", "août", "sept.", "oct."]);
  });
});
