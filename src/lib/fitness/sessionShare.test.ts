import { describe, expect, it } from "vitest";
import { sessionShareFacts, type ShareableSession } from "@/lib/fitness/sessionShare";

type Row = [reps: number, weight: number | null, completed?: boolean];
const exercise = (name: string, ...rows: Row[]) => ({
  id: name,
  name,
  sets: null,
  reps: null,
  weight: null,
  exercise_sets: rows.map(([reps, weight, completed = true], index) => ({
    id: `${name}-${index}`,
    set_number: index + 1,
    reps,
    weight,
    completed,
  })),
});
const session = (over: Partial<ShareableSession> = {}): ShareableSession => ({
  id: "w1",
  name: "Dos et jambes",
  date: "2026-11-12",
  gym_location: "On Air",
  duration_minutes: 54,
  discipline: "muscu",
  exercises: [
    exercise("Rowing barre", [10, 70], [10, 70], [10, 70]),
    exercise("Leg curl allongé", [12, 30], [12, 35]),
    exercise("Traction prise neutre", [10, null], [8, null]),
  ],
  ...over,
});

describe("sessionShareFacts — l'image d'une séance ne dit que des faits", () => {
  it("son nom, son jour, sa salle, ses chiffres et ses exercices dans l'ordre", () => {
    const facts = sessionShareFacts(session());
    expect(facts).toMatchObject({
      name: "Dos et jambes",
      date: "2026-11-12",
      when: "Jeudi 12 novembre, On Air",
      volumeKg: 2880,
      sets: 7,
      minutes: 54,
      hidden: 0,
    });
    expect(facts.exercises.map(({ name, sets, load }) => [name, sets, load])).toEqual([
      ["Rowing barre", "3 × 10", "70 kg"],
      ["Leg curl allongé", "2 × 12", "35 kg"], // la plus lourde : « 30 à 35 kg » ne tiendrait pas
      ["Traction prise neutre", "2 × 8 à 10", ""],
    ]);
  });

  it("ce qu'on ne sait pas n'y est pas", () => {
    const facts = sessionShareFacts(
      session({ name: "  ", gym_location: "Salle inconnue", duration_minutes: 600 }),
    );
    expect(facts).toMatchObject({ name: "Séance", when: "Jeudi 12 novembre", minutes: null });
  });

  it("une série décochée ou un exercice laissé de côté ne se partage pas", () => {
    const facts = sessionShareFacts(
      session({
        exercises: [exercise("câble curl", [10, 80], [10, 80, false]), exercise("Hack squat")],
      }),
    );
    expect(facts).toMatchObject({ sets: 1, volumeKg: 800, hidden: 0 });
    expect(facts.exercises.map(({ name }) => name)).toEqual(["Câble curl"]);
  });

  it("le corps s'éclaire à l'échelle de la séance : le plus travaillé à fond, les autres à proportion", () => {
    const heat = (exercises: ShareableSession["exercises"]) =>
      Object.fromEntries(
        sessionShareFacts(session({ exercises })).families.map(({ id, heat }) => [id, heat]),
      );
    expect(heat(session().exercises)).toMatchObject({ dos: 4, jambes: 2, pecs: 0, epaules: 0 });
    // Rien de chargé : ce sont les séries qui se comparent.
    expect(
      heat([
        exercise("Dips", [10, null], [10, null], [10, null]),
        exercise("Tractions", [8, null]),
      ]),
    ).toMatchObject({ pecs: 4, dos: 2, jambes: 0 });
  });

  it("neuf exercices au plus ; au-delà, l'image dit combien il en reste", () => {
    const many = (count: number) =>
      sessionShareFacts(
        session({
          exercises: Array.from({ length: count }, (_, i) => exercise(`Exercice ${i}`, [10, 20])),
        }),
      );
    expect([many(9).exercises.length, many(9).hidden]).toEqual([9, 0]);
    expect([many(10).exercises.length, many(10).hidden]).toEqual([8, 2]);
  });
});
