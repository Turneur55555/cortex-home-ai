import { describe, expect, it } from "vitest";
import {
  bestLine,
  expectedEnd,
  hourLabel,
  markLine,
  remainingLine,
  setFigures,
  usualPace,
} from "./program";
import { heldFor } from "./timedSets";

const set = (weight: number | null, reps: number | null, completed = false) => ({
  weight,
  reps,
  completed,
});
const held = (weight: number | null, seconds: number, completed = false) => ({
  ...set(weight, 1, completed),
  ...heldFor(seconds),
});

describe("setFigures — les deux chiffres d'une série", () => {
  it.each([
    [set(12.5, 11), "12,5", "11 fois"],
    [set(0, 10), "10", "fois"],
    [set(24, 1), "24", "1 fois"],
    [held(24, 60), "24", "1 min"],
    [held(0, 45), "0:45", "min"],
    // Pas notée : on le dit, on n'écrit pas « 0 ».
    [set(null, 10), "?", "10 fois"],
    [set(20, null), "20", "à noter"],
    [set(null, null), "?", "à noter"],
  ])("%o", (value, main, detail) => {
    expect(setFigures(value)).toEqual({ main, detail });
  });
});

describe("une ligne par exercice", () => {
  it("ce qu'il reste : séries, répétitions, charge", () => {
    expect(remainingLine([set(65, 10), set(65, 10), set(65, 10)])).toBe("3 × 10, 65 kg");
    expect(remainingLine([set(0, 10), set(0, 10)])).toBe("2 × 10");
    expect(remainingLine([set(60, 12), set(65, 10)])).toBe("2 × 10 à 12, 60 à 65 kg");
    expect(remainingLine([])).toBe("Aucune série");
  });

  it("entamé : où on en est", () => {
    expect(remainingLine([set(20, 10, true), set(20, 10), set(20, 10)])).toBe("1 série sur 3");
  });

  it("fini : sa meilleure série, jamais une qui n'est pas faite", () => {
    expect(bestLine([set(22.5, 11, true), set(22.5, 10, true), set(30, 10)])).toBe("22,5 × 11");
    expect(bestLine([set(0, 10, true)])).toBe("10 fois");
    expect(bestLine([held(24, 60, true)])).toBe("24 × 1 min");
    expect(bestLine([held(0, 45, true)])).toBe("45 s");
    expect(bestLine([set(20, 10)])).toBeNull();
  });
});

describe("markLine — la dernière fois, et ce qui fait mieux", () => {
  const last = { date: "2026-12-23", sets: [set(12.5, 10), set(12.5, 9)] };
  const today = "2026-12-30";

  it("la marque à viser : une répétition de plus, à la même charge", () => {
    const line = { text: "Le 23 déc. : 12,5 × 10. Vise 11.", isBeaten: false };
    expect(markLine([set(12.5, 10)], last, today)).toEqual(line);
    // Égalée ou ratée : la marque ne change pas.
    expect(markLine([set(12.5, 10, true)], last, today)).toEqual(line);
    expect(markLine([set(10, 10, true)], last, today)).toEqual(line);
  });

  it("battue, on le dit", () => {
    expect(markLine([set(12.5, 11, true)], last, today)).toEqual({
      text: "Le 23 déc. : 12,5 × 10. Battu.",
      isBeaten: true,
    });
  });

  it("au poids du corps, au temps, hier", () => {
    expect(markLine([], { date: "2026-12-29", sets: [set(0, 10)] }, today).text).toBe(
      "Hier : 10 fois. Vise 11.",
    );
    expect(markLine([held(24, 45)], { date: "2026-12-28", sets: [held(24, 45)] }, today).text).toBe(
      "Lundi : 24 × 45 s. Vise 50 s.",
    );
  });

  it("rien à quoi se comparer : première fois", () => {
    for (const none of [null, { date: "2026-12-23", sets: [set(20, null)] }]) {
      expect(markLine([set(20, 10)], none, today).text).toBe("Première fois sur cet exercice.");
    }
  });
});

describe("l'heure de fin", () => {
  const session = (name: string, date: string, minutes: number | null, sets: number) => ({
    name,
    date,
    status: "completed",
    duration_minutes: minutes,
    exercises: [{ exercise_sets: Array.from({ length: sets }, () => ({ completed: true })) }],
  });

  it("le rythme habituel est celui de la même séance, au milieu des cinq dernières", () => {
    const past = [
      session("Pectoraux", "2026-12-23", 60, 20), // 3
      session("pectoraux ", "2026-12-18", 32, 16), // 2
      session("Pectoraux", "2026-12-16", 40, 16), // 2,5
      session("Dos", "2026-12-28", 120, 20), // une autre séance
    ];
    expect(usualPace(past, "Pectoraux")).toBe(2.5);
    expect(usualPace(past, "Jambes")).toBe(3);
  });

  it("une séance restée ouverte, sans durée ou presque vide ne dit rien du rythme", () => {
    expect(
      usualPace(
        [
          session("Dos", "2026-12-23", 600, 20),
          session("Dos", "2026-12-22", null, 20),
          session("Dos", "2026-12-21", 30, 2),
          { ...session("Dos", "2026-12-20", 30, 20), status: "active" },
        ],
        "Dos",
      ),
    ).toBeNull();
  });

  const at = (time: string) => new Date(`2026-12-30T${time}:00`);
  const end = (over: Partial<Parameters<typeof expectedEnd>[0]>) => {
    const date = expectedEnd({
      startedAt: at("18:00").toISOString(),
      now: at("18:00").getTime(),
      done: 0,
      total: 18,
      pace: 2,
      ...over,
    });
    return date && hourLabel(date);
  };

  it("au départ, l'habitude ; en route, le rythme du jour", () => {
    expect(end({})).toBe("18 h 40"); // 36 minutes, à cinq minutes près
    expect(end({ now: at("18:20").getTime(), done: 10 })).toBe("18 h 40");
    // Deux fois plus lent qu'à l'habitude : la fin recule.
    expect(end({ now: at("18:40").getTime(), done: 10 })).toBe("19 h 10");
  });

  it("une séance ouverte des heures avant la première série ne fausse pas la fin", () => {
    expect(end({ now: at("20:00").getTime(), done: 1 })).toBe("20 h 35");
  });

  it("sans habitude, il faut cinq séries pour oser une heure", () => {
    expect(end({ pace: null, now: at("18:06").getTime(), done: 3 })).toBeNull();
    expect(end({ pace: null, now: at("18:10").getTime(), done: 5 })).toBe("18 h 40");
  });

  it("tout est fait : rien à annoncer", () => {
    expect(end({ done: 18 })).toBeNull();
  });

  it("« 19 h » et non « 19 h 00 »", () => {
    expect(hourLabel(at("19:00"))).toBe("19 h");
    expect(hourLabel(at("9:05".padStart(5, "0")))).toBe("9 h 05");
  });
});
