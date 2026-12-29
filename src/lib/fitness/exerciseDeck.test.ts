import { describe, expect, it } from "vitest";
import { buildDeck, deckCore, searchExercises, type DeckCard } from "./exerciseDeck";

type Set = { reps?: number | null; weight?: number | null; duration_seconds?: number };
const row = (id: string, name: string, sets: Set[]) => ({
  id,
  name,
  sets: null,
  reps: null,
  weight: null,
  exercise_sets: sets.map((set, i) => ({
    id: `${id}-${i}`,
    set_number: i + 1,
    reps: set.reps ?? null,
    weight: set.weight ?? null,
    duration_seconds: set.duration_seconds ?? null,
    completed: true,
  })),
});
const session = (date: string, exercises: ReturnType<typeof row>[], status = "completed") => ({
  id: date,
  name: "Séance",
  date,
  created_at: `${date}T10:00:00Z`,
  status,
  discipline: "muscu",
  duration_minutes: 30,
  exercises,
});

describe("la collection", () => {
  it("une carte par exercice, la plus jouée d'abord, avec son record", () => {
    const deck = buildDeck([
      session("2026-11-02", [
        row("a", "Développé couché barre", [{ reps: 8, weight: 42.5 }]),
        row("b", "Traction prise neutre", [{ reps: 7 }, { reps: 9 }]),
      ]),
      session("2026-11-04", [row("c", "Développé couché barre", [{ reps: 5, weight: 50 }])]),
      session("2026-11-05", [row("d", "Planche", [{ reps: 1, duration_seconds: 75 }])]),
    ]);
    expect(deck.map((c) => [c.name, c.times, c.best])).toEqual([
      ["Développé couché barre", 2, { value: "50", unit: "kg" }],
      ["Planche", 1, { value: "1:15", unit: "min" }],
      ["Traction prise neutre", 1, { value: "9", unit: "reps" }],
    ]);
    expect(deck[0].family).toBe("pecs");
  });

  it("ni séance en cours, ni séance d'avant le départ, ni bloc d'un cours", () => {
    const sets = [{ reps: 8, weight: 40 }];
    expect(
      buildDeck([
        session("2025-05-01", [row("a", "Dips", sets)]),
        session("2026-11-02", [row("b", "Dips", sets)], "active"),
        { ...session("2026-11-03", [row("c", "Retour au calme", sets)]), name: "Pilates Lagree" },
      ]),
    ).toEqual([]);
  });

  it("le noyau : le moins d'exercices pour l'essentiel de l'entraînement", () => {
    const card = (times: number, i: number): DeckCard => ({
      key: `${i}`,
      name: `${i}`,
      times,
      family: undefined,
      best: null,
    });
    const deck = [30, 25, 20, 10, 5, 4, 3, 1, 1, 1].map(card);
    expect(deckCore(deck)).toEqual({ count: 4, percent: 85 });
    expect(deckCore(deck.slice(0, 5))).toBeNull();
  });
});

it("la recherche accepte les mots dans le désordre, sans accent, et les noms anglais", () => {
  const items = [
    { name: "Curl incliné haltères", group: "Biceps" },
    { name: "Développé assis machine", group: "Pectoraux", keywords: ["Machine Chest Press"] },
    { name: "Rowing haltères buste penché", group: "Dos" },
  ];
  const found = (query: string) => searchExercises(items, query).map((item) => item.name);
  expect(found("")).toHaveLength(3);
  expect(found("haltere curl")).toEqual(["Curl incliné haltères"]);
  expect(found("chest press")).toEqual(["Développé assis machine"]);
  expect(found("dos haltères")).toEqual(["Rowing haltères buste penché"]);
  expect(found("curl barre")).toEqual([]);
});
