import { describe, expect, it } from "vitest";
import { addDaysYMD } from "@/lib/dates";
import { computeAdaptiveTdee } from "@/lib/fitness/adaptiveTdee";
import { dinnerToNote, WEIGH_IN_EVERY_DAYS, weighInToNote } from "./toNote";

const dinner = (over: Partial<Parameters<typeof dinnerToNote>[0]> = {}) =>
  dinnerToNote({
    yesterday: "2026-12-24",
    yesterdayMeals: [{ meal: "gouter" }],
    closedDates: new Set(),
    lastLoggedDate: "2026-12-24",
    ...over,
  });

describe("dinnerToNote", () => {
  it("des repas notés hier, mais pas le dîner : on le demande", () => {
    expect(dinner()).toBe(true);
  });
  it("dîner noté, ou journée bouclée : rien à demander", () => {
    expect(dinner({ yesterdayMeals: [{ meal: "diner" }] })).toBe(false);
    expect(dinner({ closedDates: new Set(["2026-12-24"]) })).toBe(false);
  });
  it("pas encore lu n'est pas « rien de noté »", () => {
    expect(dinner({ yesterdayMeals: undefined })).toBe(false);
  });
  it("journée vide : on relance qui note ses repas, pas qui a arrêté", () => {
    expect(dinner({ yesterdayMeals: [], lastLoggedDate: "2026-12-22" })).toBe(true);
    expect(dinner({ yesterdayMeals: [], lastLoggedDate: "2026-11-01" })).toBe(false);
    expect(dinner({ yesterdayMeals: [], lastLoggedDate: null })).toBe(false);
  });
});

describe("weighInToNote", () => {
  it("deux fois par semaine, jamais avant, jamais sans pesée passée", () => {
    const last = { date: "2026-12-21", weightKg: 71.7 };
    expect(weighInToNote(last, "2026-12-24")).toBeNull();
    expect(weighInToNote(last, "2026-12-25")).toEqual({ lastWeightKg: 71.7, daysSince: 4 });
    expect(weighInToNote(null, "2026-12-25")).toBeNull();
  });

  it("suivre ce rythme suffit au calcul des calories, quel que soit le jour où on regarde", () => {
    for (let sinceLast = 0; sinceLast < WEIGH_IN_EVERY_DAYS; sinceLast++) {
      const today = "2026-12-25";
      const day = (ago: number) => addDaysYMD(today, -ago);
      const weightSamples = Array.from({ length: 12 }, (_, i) => ({
        date: day(sinceLast + i * WEIGH_IN_EVERY_DAYS),
        weight: 74 + i * 0.1,
      }));
      const nutritionLogs = Array.from({ length: 28 }, (_, i) => ({
        date: day(i),
        calories: 2000,
      }));
      const { status, reason } = computeAdaptiveTdee({ weightSamples, nutritionLogs, today });
      expect(status, reason).not.toBe("insufficient_data");
    }
  });
});
