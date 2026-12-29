import { describe, expect, it } from "vitest";
import { buildHabitRows, lastSevenDays } from "./sevenDays";

const TODAY = "2027-03-02";
const base = {
  today: TODAY,
  sessionDates: new Set(["2027-02-24", "2027-03-01", "2027-02-01"]),
  completeDates: new Set(["2027-03-01"]),
  meals: [
    { date: "2027-03-01", proteins: 99.6 },
    { date: "2027-03-01", proteins: 50 },
    { date: "2027-03-02", proteins: 100 },
    { date: "2027-03-02", proteins: null },
  ],
  proteinGoalG: 150,
  weighInDates: new Set<string>(),
};
const daysOf = (rows: ReturnType<typeof buildHabitRows>, id: string) =>
  rows.find((row) => row.id === id)?.days;

describe("tes 7 derniers jours", () => {
  it("sept dates, aujourd'hui en dernier, par-dessus un changement de mois", () => {
    expect(lastSevenDays(TODAY)).toEqual([
      "2027-02-24",
      "2027-02-25",
      "2027-02-26",
      "2027-02-27",
      "2027-02-28",
      "2027-03-01",
      "2027-03-02",
    ]);
  });

  it("une case par jour, dans l'ordre", () => {
    const rows = buildHabitRows(base);
    expect(rows.map((row) => row.id)).toEqual(["sessions", "meals", "proteins", "weighIns"]);
    expect(daysOf(rows, "sessions")).toEqual([true, false, false, false, false, true, false]);
    expect(daysOf(rows, "weighIns")).toEqual(Array(7).fill(false));
  });

  it("les protéines s'additionnent sur la journée, au gramme affiché", () => {
    // 99,6 + 50 = 149,6 : la page Nutrition affiche 150, l'objectif est donc tenu.
    expect(daysOf(buildHabitRows(base), "proteins")).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
      false,
    ]);
  });

  it("sans objectif de protéines, pas de ligne", () => {
    expect(daysOf(buildHabitRows({ ...base, proteinGoalG: null }), "proteins")).toBeUndefined();
  });

  it("une source qui ne se lit pas n'est pas « aucun jour »", () => {
    const rows = buildHabitRows({ ...base, sessionDates: null, meals: null });
    expect(daysOf(rows, "sessions")).toBeNull();
    expect(daysOf(rows, "proteins")).toBeNull();
    expect(daysOf(rows, "meals")).toHaveLength(7);
  });
});
