import { describe, expect, it } from "vitest";
import { addDaysYMD } from "@/lib/dates";
import { buildCap, goalDrift, type CapInput } from "./goalCap";

const START = "2026-03-02";
const TODAY = "2026-04-06"; // 35 jours plus tard
/** 700 kcal de moins que les besoins, 35 jours : 3,18 kg. */
const base: CapInput = {
  today: TODAY,
  goal: "fat_loss",
  startDate: START,
  startingWeightKg: 90,
  weighIns: [],
  needsKcal: 2700,
  targetKcal: 2000,
  changes: [],
  paceKgPerWeek: -0.5,
};
const cap = (over: Partial<CapInput> = {}) => buildCap({ ...base, ...over });
const weighed = (...entries: Array<[string, number]>) =>
  entries.map(([date, weightKg]) => ({ date, weightKg }));

describe("buildCap — le prévu", () => {
  it("les calories visées contre les besoins, depuis le premier jour", () => {
    const { planned, weeklyKg } = cap();
    expect(planned!.changeKg).toBeCloseTo(-3.18, 2);
    expect(planned!.kcal).toBe(2000);
    expect(planned!.path.map(({ date }) => date)).toEqual([START, TODAY]);
    expect(weeklyKg).toBe(-0.6);
  });

  it("changer de calories aujourd'hui ne réécrit pas les semaines passées", () => {
    const { planned } = cap({
      targetKcal: 2350,
      changes: [{ date: TODAY, fromKcal: 2000, toKcal: 2350 }],
    });
    expect(planned!.changeKg).toBeCloseTo(-3.18, 2);
    expect(planned!.kcal).toBe(2000);
  });

  it("un changement en route coupe le prévu en deux tronçons", () => {
    const { planned } = cap({
      targetKcal: 2350,
      changes: [{ date: "2026-03-16", fromKcal: 2000, toKcal: 2350 }],
    });
    // 14 jours à −700, puis 21 jours à −350.
    expect(planned!.changeKg).toBeCloseTo((-14 * 700 - 21 * 350) / 7700, 5);
    expect(planned!.path.map(({ date }) => date)).toEqual([START, "2026-03-16", TODAY]);
    expect(planned!.kcal).toBeNull();
  });

  it("un changement d'avant l'objectif ne compte pas", () => {
    const { planned } = cap({ changes: [{ date: START, fromKcal: 3000, toKcal: 2000 }] });
    expect(planned!.changeKg).toBeCloseTo(-3.18, 2);
    expect(planned!.kcal).toBe(2000);
  });

  it("sans calories visées : le rythme choisi ; sans rythme : rien d'inventé", () => {
    const { planned } = cap({ targetKcal: null });
    expect(planned!.changeKg).toBeCloseTo(-2.5, 5);
    expect(planned).toMatchObject({ basis: "pace", kcal: null });
    expect(cap({ needsKcal: null, paceKgPerWeek: null }).planned).toBeNull();
  });
});

describe("buildCap — le réel", () => {
  it("la moyenne des 7 derniers jours, contre le poids de départ", () => {
    const { status, real, onTrack } = cap({
      weighIns: weighed(["2026-04-02", 91], ["2026-04-04", 92], ["2026-04-06", 91.5]),
    });
    expect(status).toBe("ready");
    expect(real!.changeKg).toBe(1.5);
    expect(onTrack).toBe(false);
  });

  it("une pesée d'avant l'objectif ne fait pas partie du chemin", () => {
    const { real } = cap({ weighIns: weighed(["2026-02-20", 95], ["2026-04-06", 89]) });
    expect(real!.path).toEqual([
      { date: START, weightKg: 90 },
      { date: "2026-04-06", weightKg: 89 },
    ]);
  });

  it("le plus long silence se compte en jours sans pesée", () => {
    const { silence } = cap({ weighIns: weighed(["2026-04-04", 91], ["2026-04-06", 91]) });
    expect(silence).toEqual({ from: START, to: "2026-04-04", days: 32 });
    const often = Array.from({ length: 7 }, (_, week) => addDaysYMD(START, 5 * (week + 1)));
    expect(cap({ weighIns: often.map((date) => ({ date, weightKg: 89 })) }).silence).toBeNull();
  });

  it("sans poids de départ : la moyenne du moment, sinon la première pesée d'après", () => {
    const around = weighed(["2026-02-28", 88], ["2026-03-02", 88.4], ["2026-04-06", 87.2]);
    expect(cap({ startingWeightKg: null, weighIns: around }).real!.changeKg).toBe(-1);
    const later = weighed(["2026-03-20", 88], ["2026-04-06", 87]);
    expect(cap({ startingWeightKg: null, weighIns: later }).real!.changeKg).toBe(-1);
  });
});

describe("buildCap — quand on peut conclure", () => {
  it("un objectif de moins de deux semaines attend, même avec des pesées", () => {
    const { status, daysLeft, onTrack } = cap({
      today: "2026-03-10",
      weighIns: weighed(["2026-03-09", 87]),
    });
    expect({ status, daysLeft, onTrack }).toEqual({ status: "early", daysLeft: 6, onTrack: false });
  });

  it("une pesée vieille de plus de deux semaines ne dit plus où tu en es", () => {
    expect(cap({ weighIns: weighed(["2026-03-22", 88]) }).status).toBe("stale");
    expect(cap({ weighIns: weighed(["2026-03-23", 88]) }).status).toBe("ready");
    expect(cap().status).toBe("stale");
  });

  it("aucun poids de départ, aucune pesée : rien à comparer", () => {
    expect(cap({ startingWeightKg: null })).toMatchObject({
      status: "unweighed",
      planned: null,
      real: null,
    });
  });

  it("dans le cap à 25 % près, jamais dans le mauvais sens", () => {
    const at = (weightKg: number, over: Partial<CapInput> = {}) =>
      cap({ weighIns: weighed(["2026-04-06", weightKg]), ...over }).onTrack;
    expect(at(87.6)).toBe(true); // −2,4 kg sur −3,18 prévus
    expect(at(88)).toBe(false);
    expect(at(85)).toBe(true);
    expect(at(93, { targetKcal: 3400 })).toBe(false); // une perte de gras prévue à la hausse
    expect(at(92.5, { goal: "muscle_gain", targetKcal: 3300 })).toBe(true);
    expect(at(91, { goal: "maintenance", targetKcal: 2700 })).toBe(true);
    expect(at(92, { goal: "maintenance", targetKcal: 2700 })).toBe(false);
  });
});

describe("goalDrift — ce que l'Accueil dit de l'objectif", () => {
  const goal = { goal: "fat_loss" as const, startedAt: START, startingWeightKg: 90 };
  const drift = (weighIns: CapInput["weighIns"], over: Partial<typeof goal> = {}) =>
    goalDrift({ today: TODAY, goal: { ...goal, ...over }, weighIns });

  it("le même écart que sous la courbe de l'objectif", () => {
    const weighIns = weighed(["2026-03-20", 89], ["2026-04-04", 92], ["2026-04-05", 93]);
    expect(drift(weighIns)).toEqual({ changeKg: 2.5, since: START, away: true });
    expect(cap({ weighIns }).real!.changeKg).toBe(2.5);
  });

  it("dans le bon sens, ou à un demi-kilo près : rien ne part à l'envers", () => {
    expect(drift(weighed(["2026-04-05", 88]))).toMatchObject({ changeKg: -2, away: false });
    expect(drift(weighed(["2026-04-05", 90.5]))).toMatchObject({ changeKg: 0.5, away: false });
  });

  it("se tait les deux premières semaines, et quand la dernière pesée est trop vieille", () => {
    expect(drift(weighed(["2026-04-05", 92]), { startedAt: "2026-03-30" })).toBeNull();
    expect(drift(weighed(["2026-03-10", 92]))).toBeNull();
    expect(drift([])).toBeNull();
  });
});
