import { describe, expect, it } from "vitest";
import { dinnerToNote, weighInToNote } from "./toNote";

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
  it("une fois par semaine, jamais avant, jamais sans pesée passée", () => {
    const last = { date: "2026-12-18", weightKg: 71.7 };
    expect(weighInToNote(last, "2026-12-24")).toBeNull();
    expect(weighInToNote(last, "2026-12-25")).toEqual({ lastWeightKg: 71.7, daysSince: 7 });
    expect(weighInToNote(null, "2026-12-25")).toBeNull();
  });
});
