import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildSessionRecap } from "@/lib/fitness/rpg/sessionRecap";
import {
  describeEffort,
  describeSeconds,
  effortChange,
  effortOf,
  formatClock,
  heldFor,
  heldSeconds,
  holdChoices,
  isHeldExercise,
  isTimedSet,
  parseHold,
  stepHold,
} from "./timedSets";

describe("une série au temps est une répétition tenue", () => {
  it("compte pour une série, sans multiplier la charge par les secondes", () => {
    const exercise_sets = [heldFor(60), heldFor(60), heldFor(60)].map((e) => ({
      ...e,
      weight: 24,
    }));
    expect(buildSessionRecap([{ id: "f", name: "Farmer’s Carry", exercise_sets }])).toMatchObject({
      totalSets: 3,
      totalVolumeKg: 72,
    });
  });

  it("une série en répétitions ne porte aucune trace du temps", () => {
    expect(effortOf({ reps: 10, duration_seconds: null })).toStrictEqual({ reps: 10 });
    expect(effortOf({ reps: 1, duration_seconds: 45 })).toStrictEqual(heldFor(45));
    expect(
      [0, null, undefined, Number.NaN].map((s) => heldSeconds({ duration_seconds: s })),
    ).toEqual([null, null, null, null]);
  });

  it("n'écrit que ce qui change, et revenir aux répétitions efface le temps", () => {
    expect(effortChange({ reps: 10 }, heldFor(45))).toStrictEqual(heldFor(45));
    expect(effortChange(heldFor(45), heldFor(50))).toStrictEqual({ duration_seconds: 50 });
    expect(effortChange(heldFor(45), { reps: 12 })).toStrictEqual({
      reps: 12,
      duration_seconds: null,
    });
    expect(effortChange({ reps: 10 }, { reps: 10 })).toStrictEqual({});
  });

  it("les deux colonnes sont facultatives, sans contrainte qui bloquerait une séance", () => {
    const sql = readFileSync(
      "supabase/migrations/20261226130000_exercise_sets_duration_seconds.sql",
      "utf8",
    ).replace(/--.*$/gm, "");
    expect(sql).toMatch(/exercise_sets\s+ADD COLUMN IF NOT EXISTS duration_seconds smallint;/);
    expect(sql).toMatch(
      /workout_template_exercises\s+ADD COLUMN IF NOT EXISTS default_duration_seconds smallint;/,
    );
    expect(sql).not.toMatch(/CHECK|NOT NULL|UNIQUE/);
  });
});

describe("au temps, ou en répétitions ?", () => {
  it.each([
    "Farmer’s Carry",
    "farmers walk",
    "Chaise",
    "Planche",
    "Planche latérale",
    "Gainage",
    "Leg extension isométrique",
    "Corde à sauter",
  ])("%s se propose au temps", (name) => expect(isHeldExercise(name)).toBe(true));

  it.each([
    "Relevé de jambes chaise romaine",
    "full planche pompes",
    "à genoux planche tap shoulder male",
    "Leg extension 3 secondes",
    "Tirage horizontal assis",
  ])("%s se compte", (name) => expect(isHeldExercise(name)).toBe(false));

  it("les chiffres saisis l'emportent sur le nom de l'exercice", () => {
    expect(isTimedSet({ reps: null }, "Chaise")).toBe(true);
    expect(isTimedSet({ reps: 12 }, "Chaise")).toBe(false);
    expect(isTimedSet(heldFor(30), "Tirage")).toBe(true);
  });
});

describe("la saisie", () => {
  it("les boutons avancent de cinq secondes, entre 5 s et une heure", () => {
    expect([stepHold(45, 1), stepHold(45, -1), stepHold(5, -1)]).toEqual([50, 40, 5]);
    expect([stepHold(null, 1), stepHold(3600, 1)]).toEqual([30, 3600]);
  });

  it("le pavé se lit comme un minuteur", () => {
    expect(["45", "90", "100", "130", "5"].map(parseHold)).toEqual([45, 90, 60, 90, 5]);
    expect(["", "0", "000", "9999", "4,5"].map(parseHold)).toEqual([null, null, null, null, null]);
  });

  it("propose un pas de moins, le prévu, un et deux pas de plus", () => {
    expect(holdChoices(45)).toEqual([40, 45, 50, 55]);
    expect(holdChoices(5)).toEqual([5, 10, 15, 20]);
  });
});

describe("l'affichage", () => {
  it("dit une durée, en toutes lettres ou en chiffres", () => {
    expect([45, 60, 65, 90].map(describeSeconds)).toEqual([
      "45 s",
      "1 min",
      "1 min 05",
      "1 min 30",
    ]);
    expect([5, 45, 60, 90].map(formatClock)).toEqual(["0:05", "0:45", "1:00", "1:30"]);
  });

  it("dit un effort, quel qu'il soit", () => {
    expect(describeEffort(heldFor(60))).toBe("1 min");
    expect(describeEffort({ reps: 10 })).toBe("10");
    expect(describeEffort({ reps: null })).toBeNull();
  });
});
