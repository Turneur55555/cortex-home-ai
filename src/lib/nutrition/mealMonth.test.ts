import { describe, expect, it } from "vitest";
import { DAY_COMPLETING_MEALS } from "./dayCompletion";
import { buildMealMonth, missingMeal } from "./mealMonth";

const TODAY = "2026-12-30"; // un mercredi
const [LUNCH, DINNER] = DAY_COMPLETING_MEALS;
const row = (date: string, meal: string, calories = 500, name = "Poulet") => ({
  date,
  meal,
  name,
  calories,
  proteins: 40,
  carbs: 50,
  fats: 10,
});
const month = (rows: ReturnType<typeof row>[], closed: string[] = []) =>
  buildMealMonth({ rows, closedDates: new Set(closed), today: TODAY });
const day = (built: ReturnType<typeof month>, date: string) =>
  built.weeks.flat().find((d) => d?.date === date);

describe("buildMealMonth", () => {
  it("trente jours, aujourd'hui compris, rangés du lundi au dimanche", () => {
    const { weeks } = month([]);
    const days = weeks.flat().filter((d) => d !== null);
    expect(days).toHaveLength(30);
    expect([days[0]?.date, days.at(-1)?.date]).toEqual(["2026-12-01", TODAY]);
    // Le 1er décembre 2026 est un mardi, le 30 un mercredi.
    expect(weeks[0].map((d) => d?.date.slice(8))).toEqual([
      undefined,
      "01",
      "02",
      "03",
      "04",
      "05",
      "06",
    ]);
    expect(weeks).toHaveLength(5);
    expect(weeks[4].slice(3)).toEqual([null, null, null, null]);
  });

  it("complète, à finir, vide ; aujourd'hui n'est encore rien de tout ça", () => {
    const built = month(
      [
        row("2026-12-27", LUNCH),
        row("2026-12-27", DINNER, 700),
        row("2026-12-28", LUNCH),
        row("2026-12-29", "gouter"),
        row(TODAY, "petit-dejeuner"),
      ],
      ["2026-12-29"],
    );
    expect(day(built, "2026-12-27")).toMatchObject({ state: "complete", calories: 1200 });
    expect(day(built, "2026-12-28")?.state).toBe("started");
    expect(day(built, "2026-12-29")?.state).toBe("complete"); // bouclée
    expect(day(built, "2026-12-26")?.state).toBe("empty");
    expect(day(built, TODAY)?.state).toBe("today");
    expect(built.counts).toEqual({ complete: 2, started: 1, empty: 26, today: 1 });
  });

  it("aujourd'hui, une fois le déjeuner et le dîner notés, est complète", () => {
    const built = month([row(TODAY, LUNCH), row(TODAY, DINNER)]);
    expect(day(built, TODAY)?.state).toBe("complete");
  });

  it("dit le repas qui manque à la plupart des journées à finir, la plus récente d'abord", () => {
    const built = month([
      row("2026-12-08", LUNCH),
      row("2026-12-18", LUNCH),
      row("2026-12-23", LUNCH),
      row("2026-12-05", "petit-dejeuner"),
    ]);
    expect(built.toFinish.map(({ date }) => date)).toEqual([
      "2026-12-23",
      "2026-12-18",
      "2026-12-08",
      "2026-12-05",
    ]);
    expect(built.missing?.meal).toBe(DINNER);
    expect(built.missing?.days.map(({ date }) => date)).toEqual([
      "2026-12-23",
      "2026-12-18",
      "2026-12-08",
    ]);
  });

  it("le déjeuner peut manquer aussi ; partagé, aucun ne se nomme", () => {
    expect(month([row("2026-12-08", DINNER)]).missing?.meal).toBe(LUNCH);
    expect(month([row("2026-12-08", DINNER), row("2026-12-09", LUNCH)]).missing).toBeNull();
    expect(month([]).missing).toBeNull();
  });

  it("les moyennes ne comptent que les journées complètes", () => {
    const built = month([
      row("2026-12-02", LUNCH, 600),
      row("2026-12-02", DINNER, 600),
      row("2026-12-28", LUNCH, 900),
      row("2026-12-28", DINNER, 900),
      row("2026-12-29", LUNCH, 300),
    ]);
    expect(built.average.month).toMatchObject({ calories: 1500, completeDays: 2 });
    expect(built.average.week).toMatchObject({ calories: 1800, completeDays: 1 });
  });
});

it("le déjeuner se réclame avant le dîner", () => {
  expect(missingMeal(new Set())).toBe(LUNCH);
  expect(missingMeal(new Set(["gouter", LUNCH]))).toBe(DINNER);
  expect(missingMeal(new Set([LUNCH, DINNER]))).toBeNull();
});
