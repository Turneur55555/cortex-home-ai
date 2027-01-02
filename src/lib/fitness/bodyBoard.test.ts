import { describe, expect, it } from "vitest";
import { addDaysYMD } from "@/lib/dates";
import {
  buildGoalDoubt,
  buildTapeBoard,
  buildYearStory,
  intakeFromBalance,
  isStale,
  readIntake,
} from "./bodyBoard";
import type { WeighIn } from "./weightLog";

const TODAY = "2027-03-31";

describe("isStale", () => {
  it("trente jours tiennent encore, trente et un datent", () => {
    expect(isStale(addDaysYMD(TODAY, -30), TODAY)).toBe(false);
    expect(isStale(addDaysYMD(TODAY, -31), TODAY)).toBe(true);
  });
});

describe("buildTapeBoard — les tours de mètre", () => {
  const tapes = { chest: 100, waist: 90, hips: 98 };

  it("se compare à la plus ancienne séance des trois mois d'avant", () => {
    const board = buildTapeBoard([
      { date: "2026-10-01", chest: 90, waist: 99, hips: 99 },
      { date: "2027-01-10", chest: 98, waist: 94.4, hips: 98 },
      { date: "2027-02-20", chest: 99, waist: 92, hips: 98 },
      { date: "2027-03-20", ...tapes },
    ]);
    expect(board.date).toBe("2027-03-20");
    expect(board.since).toBe("2027-01-10");
    expect(board.measures.waist).toEqual({ date: "2027-03-20", value: 90, delta: -4.4 });
    expect(board.measures.hips?.delta).toBe(0);
  });

  it("rien dans les trois mois : la séance d'avant, même lointaine", () => {
    const board = buildTapeBoard([
      { date: "2026-03-01", chest: 95, waist: 97, hips: 98 },
      { date: "2026-06-01", chest: 96, waist: 95, hips: 98 },
      { date: "2027-03-20", ...tapes },
    ]);
    expect(board.since).toBe("2026-06-01");
    expect(board.measures.chest?.delta).toBe(4);
  });

  it("un tour isolé n'est pas une séance de mesures, mais sa valeur compte", () => {
    const board = buildTapeBoard([
      { date: "2027-02-01", ...tapes },
      { date: "2027-03-20", waist: 88 },
    ]);
    expect(board.date).toBe("2027-02-01");
    expect(board.since).toBeNull();
    expect(board.measures.waist).toEqual({ date: "2027-03-20", value: 88, delta: null });
  });

  it("un tour absent de la séance de référence n'invente pas d'écart", () => {
    const board = buildTapeBoard([
      { date: "2027-02-01", ...tapes },
      { date: "2027-03-20", ...tapes, left_arm: 35 },
    ]);
    expect(board.measures.left_arm).toEqual({ date: "2027-03-20", value: 35, delta: null });
    expect(board.measures.right_arm).toBeNull();
  });

  it("une cuisse mesurée en short large ne se compare pas", () => {
    const board = buildTapeBoard([
      { date: "2027-02-01", ...tapes, left_thigh: 68, right_thigh: 62 },
      { date: "2027-03-20", ...tapes, left_thigh: 60, right_thigh: 60 },
    ]);
    expect(board.measures.left_thigh).toEqual({ date: "2027-03-20", value: 60, delta: null });
    expect(board.measures.right_thigh?.delta).toBe(-2);
  });

  it("aucune mesure : tout est inconnu", () => {
    const board = buildTapeBoard([]);
    expect(board).toMatchObject({ date: null, since: null });
    expect(Object.values(board.measures).every((measure) => measure === null)).toBe(true);
  });
});

describe("buildYearStory — l'année de poids", () => {
  const year = (weights: Array<[string, number]>) =>
    buildYearStory(
      weights.map(([date, weight]) => ({ date, weight })),
      TODAY,
    );

  it("ce qui a été perdu, et ce qui est revenu depuis le creux", () => {
    const story = year([
      ["2026-05-01", 90],
      ["2026-09-01", 80],
      ["2026-09-02", 80.4],
      ["2027-03-20", 83.5],
    ])!;
    expect(story.changeKg).toBe(-6.5);
    expect(story.turn).toEqual({ date: "2026-09-01", weightKg: 80, changeKg: 3.5 });
  });

  it("une prise de masse se retourne dans l'autre sens", () => {
    const story = year([
      ["2026-05-01", 70],
      ["2026-12-01", 78],
      ["2027-03-20", 75],
    ])!;
    expect(story.changeKg).toBe(5);
    expect(story.turn?.changeKg).toBe(-3);
  });

  it("une descente continue n'a pas de retournement", () => {
    expect(
      year([
        ["2026-05-01", 90],
        ["2026-12-01", 85],
        ["2027-03-20", 84.5],
      ])?.turn,
    ).toBeNull();
  });

  it("le dernier creux compte, pas la petite variation d'un matin", () => {
    expect(
      year([
        ["2026-05-01", 90],
        ["2026-12-01", 84],
        ["2027-03-20", 84.8],
      ])?.turn,
    ).toBeNull();
  });

  it("rien avant le 1er février 2026, rien avec une seule pesée", () => {
    const rows = [
      { date: "2025-12-01", weight: 95 },
      { date: "2026-02-01", weight: 90 },
      { date: "2026-04-01", weight: 88 },
    ];
    expect(buildYearStory(rows, "2026-05-01")?.points[0].date).toBe("2026-02-01");
    expect(year([["2027-03-20", 84]])).toBeNull();
  });
});

describe("buildGoalDoubt — un poids visé hors d'atteinte", () => {
  // 80 kg à 20 % de gras : 64 kg qui ne sont pas du gras.
  const measure = { date: "2027-03-01", weightKg: 80, bodyFatPercent: 20 };
  const goal = {
    targetWeightKg: 65,
    targetBodyFatPercent: null,
    projectedWeightKg: null,
    measure,
    sex: "homme" as const,
  };

  it("il ne resterait presque plus de gras : trois poids tenables à la place", () => {
    expect(buildGoalDoubt(goal)).toEqual({
      kind: "lean",
      fatLeftKg: 1,
      measuredOn: "2027-03-01",
      choices: [
        { percent: 10, weightKg: 71 },
        { percent: 12, weightKg: 72.5 },
        { percent: 15, weightKg: 75.5 },
      ],
    });
  });

  it("sous le poids du muscle, le gras restant est négatif", () => {
    expect(buildGoalDoubt({ ...goal, targetWeightKg: 62 })?.fatLeftKg).toBe(-2);
  });

  it("un objectif raisonnable ne dit rien", () => {
    expect(buildGoalDoubt({ ...goal, targetWeightKg: 72 })).toBeNull();
  });

  it("un poids et un taux qui se contredisent", () => {
    expect(buildGoalDoubt({ ...goal, targetWeightKg: 72, targetBodyFatPercent: 18 })?.kind).toBe(
      "conflict",
    );
    expect(buildGoalDoubt({ ...goal, targetWeightKg: 72, targetBodyFatPercent: 12 })).toBeNull();
  });

  it("le minimum d'une femme est plus haut", () => {
    const woman = { ...goal, targetWeightKg: 71 };
    expect(buildGoalDoubt(woman)).toBeNull();
    const doubt = buildGoalDoubt({ ...woman, sex: "femme" });
    expect(doubt?.kind).toBe("lean");
    expect(doubt?.choices.map(({ percent }) => percent)).toEqual([18, 21, 25]);
  });

  it("sans poids visé ou sans masse grasse récente, on ne conclut pas", () => {
    expect(buildGoalDoubt({ ...goal, targetWeightKg: null })).toBeNull();
    expect(buildGoalDoubt({ ...goal, measure: null })).toBeNull();
  });
});

describe("intakeFromBalance — ce que la balance dit des repas", () => {
  /** Trois pesées au début, trois à la fin, un mois d'écart. */
  const around = (startKg: number, endKg: number): WeighIn[] => [
    { date: "2027-02-26", weightKg: startKg },
    { date: "2027-02-27", weightKg: startKg },
    { date: "2027-02-28", weightKg: startKg },
    { date: "2027-03-28", weightKg: endKg },
    { date: "2027-03-29", weightKg: endKg },
    { date: "2027-03-30", weightKg: endKg },
  ];

  it("un poids stable : tu as mangé ce que tu brûles", () => {
    expect(intakeFromBalance(around(80, 80), 2400, TODAY)).toEqual({
      kcal: 2400,
      from: "2027-02-26",
      to: "2027-03-30",
    });
  });

  it("un kilo pris en 30 jours : environ 250 de plus par jour, au 50 près", () => {
    expect(intakeFromBalance(around(80, 81), 2400, TODAY)?.kcal).toBe(2650);
    expect(intakeFromBalance(around(80, 79), 2400, TODAY)?.kcal).toBe(2150);
  });

  it("se tait sans assez de pesées, trop vieilles ou trop rapprochées", () => {
    const points = around(80, 81);
    expect(intakeFromBalance(points.slice(1), 2400, TODAY)).toBeNull();
    expect(intakeFromBalance(points, 2400, addDaysYMD(TODAY, 8))).toBeNull();
    const close = points.map((point, i) => ({ ...point, date: addDaysYMD(TODAY, -20 + i * 3) }));
    expect(intakeFromBalance(close, 2400, TODAY)).toBeNull();
    expect(intakeFromBalance([], 2400, TODAY)).toBeNull();
  });

  it("part des huit dernières semaines dès qu'elles suffisent", () => {
    const old = [1, 2, 3].map((n) => ({ date: `2027-01-0${n}`, weightKg: 60 }));
    expect(intakeFromBalance([...old, ...around(80, 80)], 2400, TODAY)?.from).toBe("2027-02-26");
  });

  it("une pesée isolée en tête de période ne fait pas taire les suivantes", () => {
    const lone = [{ date: "2027-02-12", weightKg: 60 }];
    expect(intakeFromBalance([...lone, ...around(80, 80)], 2400, TODAY)?.from).toBe("2027-02-26");
  });

  it("une pesée qui sort des huit semaines ne fait pas disparaître le chiffre du jour au lendemain", () => {
    const points = around(80, 82);
    const lastDay = addDaysYMD("2027-02-26", 56);
    // Il continue de se peser : seul le début de la période vieillit.
    const later = [0, 1, 2].map((n) => ({ date: addDaysYMD(lastDay, n - 1), weightKg: 82 }));
    const read = (today: string) =>
      intakeFromBalance([...points.slice(0, 3), ...later], 2400, today);
    expect(read(lastDay)?.from).toBe("2027-02-26");
    expect(read(addDaysYMD(lastDay, 1))).toEqual(read(lastDay));
    expect(read(addDaysYMD(lastDay, 2))?.from).toBe("2027-02-26");
  });

  it("au-delà de trois mois, un ancien poids ne dit plus rien d'aujourd'hui", () => {
    const old = [1, 2, 3].map((n) => ({ date: addDaysYMD(TODAY, -95 + n), weightKg: 80 }));
    const recent = around(80, 82).slice(3);
    expect(intakeFromBalance([...old, ...recent], 2400, TODAY)).toBeNull();
  });
});

describe("readIntake — pourquoi l'écart", () => {
  const intake = { kcal: 2400, from: "2027-03-11", to: "2027-03-30" };
  const logged = (days: number) =>
    new Set(Array.from({ length: days }, (_, i) => addDaysYMD("2027-03-11", i)));
  const read = (targetKcal: number, completeDates = logged(20)) =>
    readIntake({ intake, targetKcal, completeDates, today: TODAY });

  it("à moins de 150 kcal, la balance confirme", () => {
    expect(read(2300).kind).toBe("match");
    expect(read(2500).kind).toBe("match");
  });

  it("moins que prévu", () => {
    expect(read(2700).kind).toBe("less");
  });

  it("plus que prévu, avec un jour sur quatre non noté : ce sont eux", () => {
    expect(read(2000, logged(15))).toEqual({ kind: "unlogged", missing: 5, days: 20 });
  });

  it("ne compte les journées que sur huit semaines, les seules lues", () => {
    const long = { ...intake, from: addDaysYMD(TODAY, -80) };
    expect(
      readIntake({ intake: long, targetKcal: 2000, completeDates: new Set(), today: TODAY }),
    ).toEqual({ kind: "unlogged", missing: 56, days: 56 });
  });

  it("plus que prévu, alors que presque tout est noté : les portions", () => {
    expect(read(2000, logged(16)).kind).toBe("portions");
  });
});
