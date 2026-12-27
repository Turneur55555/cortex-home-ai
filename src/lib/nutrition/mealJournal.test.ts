import { describe, expect, it } from "vitest";
import { addDaysYMD } from "@/lib/dates";
import { buildMealJournal, journalStart } from "./mealJournal";

const TODAY = "2026-05-03"; // un dimanche
const FIRST = "2026-03-09"; // le lundi, huit semaines plus tôt
const isWeekend = (index: number) => index % 7 >= 5;

/** `noted(index)` : les repas du jour n° `index` depuis le premier lundi. */
const journal = (noted: (index: number) => string[], over = {}) =>
  buildMealJournal({
    rows: Array.from({ length: 55 }, (_, index) => index).flatMap((index) =>
      noted(index).map((meal) => ({ date: addDaysYMD(FIRST, index), meal })),
    ),
    closedDates: new Set<string>(),
    since: null,
    today: TODAY,
    ...over,
  });
const FULL = ["dejeuner", "diner"];

describe("journalStart", () => {
  it("huit semaines, la dernière étant celle d'hier", () => {
    expect(journalStart(TODAY)).toBe(FIRST);
    // Le lundi, la semaine qui commence n'a encore aucun jour fini : la grille ne bouge pas.
    expect(journalStart("2026-05-04")).toBe(FIRST);
    expect(journalStart("2026-05-05")).toBe("2026-03-16");
  });
});

describe("buildMealJournal", () => {
  it("un jour est complet, commencé ou vide ; aujourd'hui et la suite restent hors période", () => {
    const { weeks, days, complete } = journal((index) =>
      index === 0 ? FULL : index === 1 ? ["dejeuner"] : [],
    );
    expect(weeks).toHaveLength(8);
    expect(weeks[0].days).toEqual(["complete", "started", ...Array(5).fill("empty")]);
    expect(weeks[7].monday).toBe("2026-04-27");
    expect(weeks[7].days[5]).toBe("empty");
    expect(weeks[7].days[6]).toBeNull();
    expect([complete, days]).toEqual([1, 55]);
  });

  it("une journée bouclée compte, même sans dîner", () => {
    const { complete } = journal((index) => (index === 3 ? ["petit_dejeuner"] : []), {
      closedDates: new Set([addDaysYMD(FIRST, 3)]),
    });
    expect(complete).toBe(1);
  });

  it("rien ne compte avant le premier jour de l'objectif", () => {
    const { weeks, days } = journal(() => FULL, { since: "2026-03-12" });
    expect(weeks[0].days.slice(0, 4)).toEqual([null, null, null, "complete"]);
    expect(days).toBe(52);
  });
});

describe("ce qui manque le plus", () => {
  it("le week-end, quand il est nettement moins noté que la semaine", () => {
    expect(journal((index) => (isWeekend(index) ? [] : FULL)).gap).toEqual({
      kind: "weekend",
      complete: 0,
      days: 15,
    });
  });

  it("sinon le dîner, quand il explique la moitié des trous", () => {
    expect(journal((index) => (index % 2 ? FULL : ["dejeuner"])).gap).toEqual({
      kind: "dinner",
      days: 28,
    });
  });

  it("sinon, des jours entiers", () => {
    expect(journal((index) => (index % 2 ? FULL : [])).gap).toEqual({ kind: "days", days: 28 });
  });

  it("presque tout est noté : rien à signaler", () => {
    expect(journal((index) => (index % 10 ? FULL : [])).gap).toEqual({ kind: "none" });
  });

  it("trop peu de week-ends pour accuser le week-end", () => {
    const { gap } = journal((index) => (isWeekend(index) ? [] : FULL), { since: "2026-04-20" });
    expect(gap).toEqual({ kind: "days", days: 3 });
  });
});
