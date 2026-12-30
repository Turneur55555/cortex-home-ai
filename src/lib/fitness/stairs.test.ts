import { describe, expect, it } from "vitest";
import { buildStairs, describeSession, sinceLabel, stairAmount } from "./stairs";
import { heldFor } from "./timedSets";

/** Une séance par charge, un jour après l'autre à partir du 1er juin. */
const loads = (...weights: number[]) =>
  weights.map((weight, i) => ({
    date: new Date(Date.UTC(2026, 5, 1 + i)).toISOString().slice(0, 10),
    sets: [
      { reps: 10, weight },
      { reps: 8, weight: weight - 5 },
    ],
  }));
const values = (...weights: number[]) =>
  buildStairs(loads(...weights))?.steps.map(({ value }) => value);

describe("une marche par charge gagnée", () => {
  it("la charge la plus lourde de la séance, sa date, ses séances", () => {
    const climbs = loads(70, 70, 75, 75, 75, 80);
    expect(buildStairs(climbs)).toEqual({
      kind: "load",
      steps: [
        { value: 70, date: "2026-06-01", sessions: 2 },
        { value: 75, date: "2026-06-03", sessions: 3 },
        { value: 80, date: "2026-06-06", sessions: 1 },
      ],
      current: 2,
      next: 85,
      gain: 10,
      last: climbs[5],
      gainedOn: ["2026-06-03", "2026-06-06"],
    });
  });

  it("une faute de frappe ne fait pas une marche, un essai sans lendemain non plus", () => {
    expect(values(3.75, 4.5, 4.5, 5, 25, 5, 5)).toEqual([3.75, 4.5, 5]);
    expect(values(25, 25, 30, 27.5, 27.5, 27.5, 30)).toEqual([25, 27.5, 30]);
  });

  it("la dernière séance compte tout de suite : rien ne dit encore qu'elle est sans lendemain", () => {
    expect(values(80, 80, 85)).toEqual([80, 85]);
  });

  it("redescendu : on se tient plus bas, les marches du haut restent, rien n'est annoncé au-dessus", () => {
    const stairs = buildStairs(loads(55, 60, 60, 70, 70, 60, 60));
    expect(stairs).toMatchObject({ current: 1, next: null, gain: 5 });
    expect(stairs?.steps.map(({ sessions }) => sessions)).toEqual([1, 4, 2]);
  });

  it("redescendu entre deux marches, ou sous la première : on se tient sur sa vraie charge", () => {
    const between = buildStairs(loads(60, 80, 80, 75));
    expect(between).toMatchObject({ current: 1, next: null, gain: 15 });
    expect(between?.steps[1]).toEqual({ value: 75, date: "2026-06-04", sessions: 1 });

    const below = buildStairs(loads(70, 65, 65));
    expect(below).toMatchObject({ current: 0, next: null, gain: -5, gainedOn: [] });
    expect(below?.steps).toEqual([
      { value: 65, date: "2026-06-02", sessions: 2 },
      { value: 70, date: "2026-06-01", sessions: 1 },
    ]);
  });
});

describe("la marche suivante", () => {
  it.each([
    [[80, 85], 90],
    [[17.5, 20], 22.5],
    [[27.5, 30], 32.5],
    [[12.5], 15],
    // Un poids léger ne prend pas cinq kilos d'un coup.
    [[15, 20], 22.5],
    // Des livres converties : l'app ne devine pas la pile.
    [[5, 6.8], null],
    [[18.1, 22.5], null],
  ])("%j → %s", (weights, next) => {
    expect(buildStairs(loads(...weights))?.next).toBe(next);
  });
});

describe("sans charge", () => {
  const climb = (...sets: Parameters<typeof buildStairs>[0][number]["sets"]) => ({
    date: "2026-06-01",
    sets,
  });

  it("au poids du corps, une marche par répétition gagnée", () => {
    const stairs = buildStairs([5, 5, 6, 8].map((reps) => climb({ reps, weight: 0 })));
    expect(stairs).toMatchObject({ kind: "reps", next: 9, gain: 3 });
    expect(stairs?.steps.map(({ value }) => value)).toEqual([5, 6, 8]);
  });

  it("au temps, les secondes", () => {
    const stairs = buildStairs([30, 45].map((s) => climb({ ...heldFor(s), weight: 0 })));
    expect(stairs).toMatchObject({ kind: "time", next: 50, gain: 15 });
  });

  it("une séance sans charge notée ne fait pas redescendre, et n'est pas la marque à battre", () => {
    const loaded = climb({ reps: 15, weight: 10 });
    const stairs = buildStairs([loaded, loaded, climb({ reps: 12, weight: null })]);
    expect(stairs).toMatchObject({ current: 0, gain: 0, last: loaded });
    expect(stairs?.steps).toHaveLength(1);
  });

  it("jamais fait : pas d'escalier", () => {
    expect(buildStairs([])).toBeNull();
  });
});

describe("les mots", () => {
  it("les quantités", () => {
    expect(stairAmount("load", 12.5)).toBe("12,5 kg");
    expect(stairAmount("reps", 1)).toBe("1 répétition");
    expect(stairAmount("time", 90)).toBe("1 min 30");
  });

  it("depuis quand", () => {
    expect(sinceLabel("2026-06-20", "2026-12-30")).toBe("juin");
    expect(sinceLabel("2025-06-20", "2026-12-30")).toBe("juin 2025");
    expect(sinceLabel("2026-12-06", "2026-12-30")).toBe("le 6 décembre");
  });

  it("une séance en quelques mots", () => {
    const same = { reps: 10, weight: 85 };
    expect(describeSession([same, same, same])).toBe("85 × 10, trois fois");
    expect(describeSession([same])).toBe("85 × 10");
    expect(describeSession([same, { reps: 9, weight: 85 }])).toBe("85 × 10, 85 × 9");
    expect(describeSession([{ reps: 10, weight: 0 }])).toBe("10 reps");
    expect(describeSession([{ ...heldFor(60), weight: 24 }])).toBe("24 × 1 min");
  });
});
