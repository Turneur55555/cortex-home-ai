import { describe, expect, it } from "vitest";
import { movementOf } from "./movements";

/** « elbow:low hand:low », vu de côté ou de face. */
const describeMovement = (name: string) => {
  const movement = movementOf(name);
  return (
    movement && [movement.from, ...movement.follow.map((f) => `${f.measure}:${f.turn}`)].join(" ")
  );
};

describe("movements — comment la caméra suit chaque exercice", () => {
  it.each([
    ["Tirage vertical poignée serrée", "side elbow:low hand:low arm:low"],
    ["Traction prise neutre", "side elbow:low hand:low arm:low"],
    ["Tirage horizontal assis poitrine", "side elbow:low reach:low arm:low"],
    ["Rowing unilatéral poulie", "side elbow:low reach:low arm:low"],
    ["Face pull câble", "side elbow:low reach:low"],
    ["Pull over poulie haute", "side arm:low hand:low"],
    ["Ecarté à la poulie vis à vis", "front spread:low"],
    ["Ecarté poulie haute", "front spread:low hand:low arm:low"],
    ["Écarte poulie basse", "front spread:low hand:high"],
    ["Oiseau poulie", "front arm:high hand:high"],
    ["Élévations latérales câble", "front arm:high hand:high"],
    ["Élévation frontale épaule", "side arm:high hand:high"],
    ["Shoulder press", "front elbow:high hand:high arm:high"],
    ["Chest incliné", "side elbow:high reach:high"],
    ["Dips", "side elbow:low reach:low hand:high"],
    ["câble curl marteau with rope", "side elbow:low hand:high reach:low"],
    ["Pushdown corde", "side elbow:high hand:low reach:high"],
    ["Rotation externe de l’épaule à la poulie", "front spread:high reach:high"],
    ["Rotation interne de l’épaule", "front spread:low reach:low hand:low"],
    ["Romanian deadlift", "side hip:low"],
    ["Leg extension machine", "side knee:high"],
    ["Squat barre", "side knee:low hip:low rise:low"],
  ])("%s", (name, expected) => {
    expect(describeMovement(name)).toBe(expected);
  });

  it("une fente n'est pas un squat : les jambes alternent, les hanches en compteraient la moitié", () => {
    expect(describeMovement("Fente avant haltères")).toBe("side knee:low rise:low");
    expect(describeMovement("Fente bulgare haltères")).toBe("side knee:low rise:low");
  });

  it("le même mouvement ne part pas du même côté à la poulie et à l'haltère", () => {
    expect(describeMovement("Extension triceps au-dessus de la tête")).toBe(
      "side elbow:low hand:low",
    );
    expect(describeMovement("Extension     des triceps à la poulie haute, dos à la poulie")).toBe(
      "side elbow:high reach:high",
    );
    expect(describeMovement("Développé incliné haltères")).toBe("side elbow:low reach:low");
    expect(describeMovement("développé incliné convergent")).toBe("side elbow:high reach:high");
  });

  it.each([
    "Curl poignet haltères",
    "Wrist curl à la poulie basse",
    "Farmer’s Carry",
    "Chaise",
    "Leg extension isométrique",
    "Planche latérale",
    "câble shrug",
    "Extension mollets debout",
    "Woodchop poulie",
    "Russian twist",
    "Wheel rollout",
    "Échauffement dynamique",
    "Bloc Haut du Corps & Stabilité (ex: Push-Ups, Bicep Curl)",
    "Un exercice inconnu",
  ])("%s : la caméra ne le propose pas", (name) => {
    expect(movementOf(name)).toBeNull();
  });
});
