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
const CONTEXT = { recovery: [], autoProfile: inferSenseiAutoProfile([]) };
const generate = (training_mode?: string) =>
  generateStrengthSession({ ...ANSWERS, training_mode }, CONTEXT);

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

  it("force pure par défaut, blocs course ou HYROX en option", () => {
    expect(byId("training_mode")?.defaultValue).toBe("force");
    expect(byId("training_mode")?.options?.map((o) => o.value)).toEqual([
      "force",
      "force_cardio",
      "hyrox_prep",
    ]);
  });
});

describe("generateStrengthSession", () => {
  it("force pure : exercices et notes de l'IA, aucun bloc", async () => {
    for (const session of [await generate(), await generate("force")]) {
      expect(session.gymLocation).toBe("Keep Cool");
      expect(session.blockDiscipline).toBeUndefined();
      expect(session.template.segments).toBeUndefined();
      expect(session.template.notes).toBe(
        "Muscles sollicités : pectoraux, triceps.\nÉchauffe bien les épaules.",
      );
      expect(session.template.exercises).toEqual([
        { name: "Développé couché", sets: "4", reps: "8", weight: "60", image_path: null },
        { name: "Pompes", sets: "3", reps: "15", weight: "", image_path: null },
      ]);
    }
  });

  it("transmet les réponses et le profil déduit à la fonction de génération", async () => {
    await generate();
    expect(invoke).toHaveBeenCalledWith("coach-workout", {
      body: expect.objectContaining({
        mode: "muscu",
        muscles: ["pectoraux"],
        duration_minutes: 45,
        equipment: "salle complète",
        level: CONTEXT.autoProfile.level,
        goal: CONTEXT.autoProfile.goal,
        recovery: [],
      }),
    });
  });

  it("+ course : un bloc Running en plus de la force", async () => {
    const { template, blockDiscipline } = await generate("force_cardio");
    expect(blockDiscipline).toBe("course");
    expect(template.exercises).toHaveLength(2);
    expect(template.segments?.map((s) => s.label)).toEqual(["Running"]);
  });

  it("+ HYROX : course et deux postes, aux standards HYROX", async () => {
    const { template, blockDiscipline } = await generate("hyrox_prep");
    expect(blockDiscipline).toBe("hyrox");
    expect(template.segments).toHaveLength(3);
    expect(template.segments?.[0].label).toBe("Running");
    for (const segment of template.segments ?? []) expect(segment.stats).not.toHaveLength(0);
  });

  it("remonte l'erreur renvoyée par la fonction", async () => {
    invoke.mockResolvedValue({ data: { error: "Quota atteint" }, error: null });
    await expect(generate()).rejects.toThrow("Quota atteint");
  });
});
