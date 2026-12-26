import { describe, expect, it, vi } from "vitest";

const callFunction = vi.hoisted(() => vi.fn());
vi.mock("@/lib/callFunction", () => ({ callFunction }));

import { suggestExercises } from "./exerciseSuggestion";

const IMAGE = { b64: "AAAA", mime: "image/jpeg" };
const CANDIDATES = [{ name: "Face pull câble", group: "Dos" }];

describe("suggestExercises — trois propositions, le joueur choisit", () => {
  it("jamais plus de trois, même si le serveur en renvoie davantage", async () => {
    callFunction.mockResolvedValue({
      suggestions: [1, 2, 3, 4, 5].map((n) => ({ name: `n°${n}`, group: "Dos", confidence: 0.5 })),
      detected_machine: "Poulie",
    });
    const answer = await suggestExercises(IMAGE, CANDIDATES);
    expect(answer.suggestions.map((s) => s.name)).toEqual(["n°1", "n°2", "n°3"]);
    expect(answer.machine).toBe("Poulie");
    expect(callFunction.mock.lastCall?.slice(0, 2)).toEqual([
      "scan-exercise",
      { image_base64: "AAAA", mime_type: "image/jpeg", catalog: CANDIDATES },
    ]);
  });

  it("aucune réponse exploitable : une liste vide, pas une erreur technique", async () => {
    callFunction.mockResolvedValue(null);
    await expect(suggestExercises(IMAGE, CANDIDATES)).resolves.toEqual({
      suggestions: [],
      machine: null,
    });
  });
});
