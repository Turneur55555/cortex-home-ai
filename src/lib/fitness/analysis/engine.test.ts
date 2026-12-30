import { describe, it, expect } from "vitest";
import { analyzeExercise, type AnalyzeInput } from "./engine";
import { resolveMuscleRoles } from "./muscleRoles";
import { inferObjective } from "./profile";
import type { MuscleId } from "../muscleMapping";
import type { RecoveryStatus } from "../recovery";

function muscle(
  id: MuscleId,
  status: RecoveryStatus = "ready",
  hoursSinceLast: number | null = 100,
) {
  return { id, status, hoursSinceLast, hoursRemaining: 0 };
}

const READY_ALL = (
  [
    "pectoraux",
    "dos",
    "epaules",
    "biceps",
    "triceps",
    "abdos",
    "obliques",
    "quadriceps",
    "ischio",
    "fessiers",
    "mollets",
    "trapeze",
    "avant-bras",
    "lombaires",
  ] as MuscleId[]
).map((id) => muscle(id));

function base(overrides: Partial<AnalyzeInput> = {}): AnalyzeInput {
  return {
    exerciseName: "Développé couché",
    sessions: [
      {
        date: "2026-01-01",
        sets: [
          { reps: 10, weight: 60 },
          { reps: 10, weight: 60 },
        ],
      },
      {
        date: "2026-01-08",
        sets: [
          { reps: 10, weight: 62.5 },
          { reps: 9, weight: 62.5 },
        ],
      },
    ],
    recovery: READY_ALL,
    profile: {},
    ...overrides,
  };
}

describe("resolveMuscleRoles", () => {
  it("décompose le développé couché en principal/secondaire/stabilisateur", () => {
    const r = resolveMuscleRoles("Développé couché");
    expect(r.isGeneric).toBe(false);
    expect(r.primary).toContain("pectoraux");
    expect(r.secondary).toEqual(expect.arrayContaining(["triceps", "epaules"]));
    expect(r.primary).not.toContain("triceps"); // pas de doublon de rôle
  });

  it.each([
    ["Rotation interne de l'épaule à 90 degrés", "epaules"],
    ["Curl poignet inversé haltères", "avant-bras"],
    ["reverse butterfly", "epaules"],
    ["Bloc Core & Obliques (ex: Plank-to-Pike)", "abdos"],
  ])("%s : le même muscle que partout ailleurs, %s", (name, muscle) => {
    expect(resolveMuscleRoles(name).primary).toEqual([muscle]);
  });

  it("tombe sur le modèle générique pour un mouvement inconnu", () => {
    const r = resolveMuscleRoles("Exercice martien inconnu 42");
    expect(r.isGeneric).toBe(true);
    expect(r.primary).toHaveLength(0);
    expect(r.stabilizer.length).toBeGreaterThan(0);
  });

  it("utilise les muscles résolus par l'IA en repli", () => {
    const r = resolveMuscleRoles("Exercice custom", ["quadriceps", "fessiers"]);
    expect(r.isGeneric).toBe(false);
    expect(r.primary).toContain("quadriceps");
  });
});

describe("inferObjective", () => {
  it("privilégie l'objectif explicite", () => {
    expect(inferObjective({ explicitObjective: "posture" })).toBe("posture");
  });
  it("infère la force depuis des reps basses", () => {
    expect(inferObjective({ avgReps: 4 })).toBe("force");
  });
  it("repli général sans donnée", () => {
    expect(inferObjective({})).toBe("general");
  });
});

describe("analyzeExercise", () => {
  it("produit une fiche complète et non vide", () => {
    const a = analyzeExercise(base());
    expect(a.muscles.length).toBeGreaterThan(0);
    expect(a.physicalImpact.length).toBeGreaterThanOrEqual(2);
    expect(a.recommendations.length).toBeGreaterThan(0);
    expect(a.relevance.stars).toBeGreaterThanOrEqual(1);
    expect(a.relevance.stars).toBeLessThanOrEqual(5);
    expect(a.narrative).toMatch(/^Il fait travailler les pectoraux, puis les /);
  });

  it("détecte la progression et un record de charge", () => {
    const a = analyzeExercise(base());
    expect(a.comparison.state).toBe("progression");
    expect(a.comparison.prsBroken.some((p) => p.includes("Charge max"))).toBe(true);
  });

  it("deux séances identiques sont stables, trois un blocage ; la consigne est la même marque", () => {
    const same = ["2026-01-01", "2026-01-08", "2026-01-15"].map((date) => ({
      date,
      sets: [{ reps: 10, weight: 60 }],
    }));
    const stable = analyzeExercise(base({ sessions: same.slice(1) }));
    expect(stable.comparison.state).toBe("stable");
    expect(stable.recommendations[0]).toMatchObject({ priority: 2, text: "Vise 60 kg × 11." });

    const [first] = analyzeExercise(base({ sessions: same })).recommendations;
    expect(first).toMatchObject({ priority: 1, text: "Vise 60 kg × 11." });
    expect(first.rationale).toContain("3 séances de suite à 60 kg × 10");
  });

  it("ne demande jamais plus de charge, même tout en haut des répétitions", () => {
    const heavy = { date: "2026-01-08", sets: [{ reps: 20, weight: 60 }] };
    const texts = analyzeExercise(base({ sessions: [heavy] })).recommendations.map((r) => r.text);
    expect(texts).toContain("Vise 60 kg × 21.");
    expect(texts.join(" ")).not.toMatch(/2,5|charge \(|tempo/i);
  });

  it("reste analysable pour un exercice inconnu (modèle générique)", () => {
    const a = analyzeExercise(base({ exerciseName: "Mouvement inconnu ZZZ" }));
    expect(a.isGenericModel).toBe(true);
    expect(a.narrative).toContain("ne connaît pas encore cet exercice");
    expect(a.relevance.stars).toBeLessThanOrEqual(3);
  });

  it("recommande la récupération quand un muscle moteur est fatigué", () => {
    const rec = READY_ALL.map((m) =>
      m.id === "pectoraux" ? muscle("pectoraux", "fatigued", 10) : m,
    );
    const a = analyzeExercise(base({ recovery: rec }));
    expect(a.recommendations[0].text).toBe("Laisse-lui encore du repos.");
    expect(a.recommendations[0].rationale).toContain("pectoraux");
  });

  it("ne renvoie jamais une analyse vide même sans historique", () => {
    const a = analyzeExercise(base({ sessions: [] }));
    expect(a.comparison.state).toBe("nouveau");
    expect(a.muscles.length).toBeGreaterThan(0);
    expect(a.narrative.length).toBeGreaterThan(0);
  });
});
