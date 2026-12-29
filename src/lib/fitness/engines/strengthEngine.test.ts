import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));

import { STRENGTH_QUESTIONS, generateStrengthSession } from "./strengthEngine";
import { inferSenseiAutoProfile } from "./senseiAutoProfile";
import type { SenseiAnswers } from "./types";

const ANSWERS: SenseiAnswers = {
  muscles: ["pectoraux"],
  gym_location: "Keep Cool",
  duration_minutes: 45,
  equipment: "salle complète",
};
const PROFILE = inferSenseiAutoProfile([]);
const generate = () => generateStrengthSession(ANSWERS, PROFILE);

beforeEach(() => {
  invoke.mockResolvedValue({
    data: {
      name: "Push",
      notes: "Échauffe bien les épaules.",
      muscles_worked: ["pectoraux", "triceps"],
      exercises: [
        { name: "Développé couché", sets: 4, reps: 8, weight: 60 },
        { name: "Pompes", sets: 3, reps: 15 },
      ],
    },
    error: null,
  });
});

describe("STRENGTH_QUESTIONS", () => {
  const byId = (id: string) => STRENGTH_QUESTIONS.find((q) => q.id === id);

  it("les salles proposées suivent GYMS", () => {
    expect(byId("gym_location")?.options?.map((o) => o.value)).toEqual([
      "Maison",
      "Keep Cool",
      "On Air",
      "Fitness Park",
    ]);
  });

  it("que de la musculation : aucune question ne propose d'ajouter du cardio ou du HYROX", () => {
    expect(STRENGTH_QUESTIONS.map((q) => q.id)).toEqual([
      "muscles",
      "gym_location",
      "duration_minutes",
      "equipment",
    ]);
  });
});

describe("generateStrengthSession", () => {
  it("exercices et notes de l'IA, dans la salle choisie", async () => {
    const template = await generate();
    expect(template.gym_location).toBe("Keep Cool");
    expect(template.notes).toBe(
      "Muscles sollicités : pectoraux, triceps.\nÉchauffe bien les épaules.",
    );
    expect(template.exercises).toEqual([
      { name: "Développé couché", sets: "4", reps: "8", weight: "60", image_path: null },
      { name: "Pompes", sets: "3", reps: "15", weight: "", image_path: null },
    ]);
  });

  it("transmet les réponses et le profil déduit à la fonction de génération", async () => {
    await generate();
    expect(invoke).toHaveBeenCalledWith("coach-workout", {
      body: expect.objectContaining({
        muscles: ["pectoraux"],
        duration_minutes: 45,
        equipment: "salle complète",
        level: PROFILE.level,
        goal: PROFILE.goal,
      }),
    });
  });

  it("remonte l'erreur renvoyée par la fonction", async () => {
    invoke.mockResolvedValue({ data: { error: "Quota atteint" }, error: null });
    await expect(generate()).rejects.toThrow("Quota atteint");
  });
});
