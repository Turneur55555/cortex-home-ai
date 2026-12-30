import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));

import { localDateYMD } from "@/lib/dates";
import type { CoachRequest } from "@/lib/fitness/coachRequest";
import { composeSession, profileFor } from "./composeSession";
import type { AutoProfileWorkout } from "./senseiAutoProfile";

const REQUEST: CoachRequest = {
  muscles: ["pectoraux"],
  minutes: 45,
  gym: "On Air",
  equipment: "salle avec poulies",
};
const session = (date: string, name: string, weight: number) => ({
  id: date,
  date,
  name: "Séance",
  status: "completed",
  discipline: "muscu",
  exercises: [{ name, exercise_sets: [{ reps: 8, weight, completed: true }] }],
});
const HISTORY = [
  session("2026-10-01", "Chest press", 40),
  session("2026-10-08", "Chest press", 45),
];

beforeEach(() => {
  invoke.mockReset().mockResolvedValue({
    data: {
      name: "Poussée",
      notes: " Échauffe bien les épaules. ",
      exercises: [{ name: "Chest press", sets: 4, reps: 6, weight: 99 }],
    },
    error: null,
  });
});

describe("composeSession", () => {
  it("transmet la demande et le profil déduit, et rend une carte aux charges de la dernière fois", async () => {
    const card = await composeSession(REQUEST, HISTORY);
    expect(invoke).toHaveBeenCalledWith("coach-workout", {
      body: expect.objectContaining({
        muscles: ["pectoraux"],
        duration_minutes: 45,
        total_sets: 18,
        equipment: "salle avec poulies",
        level: expect.any(String),
        goal: expect.any(String),
      }),
    });
    expect(card).toMatchObject({
      name: "Pectoraux",
      gym: "On Air",
      notes: "Échauffe bien les épaules.",
      advice: "Tes charges sont celles de la dernière fois.",
    });
    expect(card.exercises[0].sets).toEqual(Array(4).fill({ reps: 8, weight: 45 }));
  });

  it("la séance porte le nom de la demande, pas celui que l'IA invente", async () => {
    const named = async (...muscles: string[]) =>
      (await composeSession({ ...REQUEST, muscles }, HISTORY)).name;
    expect(await named("biceps", "dos")).toBe("Dos + Biceps");
    expect(await named("dos", "biceps", "abdos")).toBe("Sur mesure");
  });

  it("une consigne glissée dans un nom n'en fait pas un autre exercice", async () => {
    invoke.mockResolvedValue({
      data: {
        exercises: [
          { name: "chest press (en isométrie 2s)", sets: 3, reps: 8 },
          { name: "Pompes (tempo lent)", sets: 3, reps: 12, weight: 0 },
        ],
      },
      error: null,
    });
    const { exercises } = await composeSession(REQUEST, HISTORY);
    expect(exercises.map(({ name }) => name)).toEqual(["Chest press", "Pompes"]);
    expect(exercises[0].sets[0].weight).toBe(45);
  });

  it("le nombre de séries demandé suit son rythme", async () => {
    // Vingt séries en trente minutes : une minute et demie par série.
    const brisk = {
      ...session("2026-10-08", "Chest press", 45),
      date: localDateYMD(),
      duration_minutes: 30,
      exercises: [
        {
          name: "Chest press",
          exercise_sets: Array(20).fill({ reps: 8, weight: 45, completed: true }),
        },
      ],
    };
    await composeSession(REQUEST, [brisk]);
    expect(invoke.mock.calls[0][1].body.total_sets).toBe(30);
  });

  it("à la maison, le matériel est celui de la maison", async () => {
    await composeSession({ ...REQUEST, gym: "Maison" }, HISTORY);
    expect(invoke.mock.calls[0][1].body.equipment).toBe("maison");
  });

  it("l'historique importé d'avant février ne sert de base à aucune séance", async () => {
    await composeSession(REQUEST, [session("2025-03-01", "Chest press", 100)]);
    expect(invoke.mock.calls[0][1].body.training_profile.sessionsConsidered).toBe(0);
  });

  it("dit ce qui ne va pas : l'erreur du serveur, pas de réseau, ou rien à proposer", async () => {
    invoke.mockResolvedValueOnce({ data: { error: "Quota atteint" }, error: null });
    await expect(composeSession(REQUEST, HISTORY)).rejects.toThrow("Quota atteint");
    invoke.mockResolvedValueOnce({ data: null, error: new Error("Failed to fetch") });
    await expect(composeSession(REQUEST, HISTORY)).rejects.toThrow("Le coach n'a pas répondu");
    invoke.mockResolvedValueOnce({ data: { name: "Vide", exercises: [] }, error: null });
    await expect(composeSession(REQUEST, HISTORY)).rejects.toThrow("n'a rien trouvé");
  });
});

describe("profileFor", () => {
  it("ne propose que des exercices jamais faits qui servent les muscles demandés", () => {
    const history: AutoProfileWorkout[] = ["2026-09-01", "2026-09-08", "2026-09-15"].map(
      (date) => ({
        date,
        discipline: "muscu",
        exercises: [{ name: "Squat", exercise_sets: [{ reps: 8, weight: 80, completed: true }] }],
      }),
    );
    const { neverDoneExercises } = profileFor(["pectoraux"], history);
    expect(neverDoneExercises.length).toBeGreaterThan(0);
    for (const { muscles } of neverDoneExercises) expect(muscles).toContain("pectoraux");
    expect(profileFor([], history).neverDoneExercises).toEqual([]);
  });
});
