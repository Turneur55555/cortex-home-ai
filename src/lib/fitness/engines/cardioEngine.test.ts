import { describe, expect, it } from "vitest";
import { CardioWorkoutEngine } from "./cardioEngine";

describe("CardioWorkoutEngine.toSessionView", () => {
  it("relit les segments stockés dans metadata sans les re-dériver", () => {
    const view = CardioWorkoutEngine.toSessionView!({
      discipline: "cardio",
      name: "Vélo — 40 min",
      duration_minutes: 40,
      metadata: {
        activity: "Vélo",
        segments: [
          {
            label: "Vélo",
            stats: [
              { label: "Résistance", value: "12" },
              { label: "Cadence", value: "85 rpm" },
            ],
          },
        ],
      },
    });

    expect(view.segments).toHaveLength(1);
    expect(view.segments[0].label).toBe("Vélo");
    expect(view.segments[0].stats).toEqual([
      { label: "Résistance", value: "12" },
      { label: "Cadence", value: "85 rpm" },
    ]);
    expect(view.summaryStats).toEqual(
      expect.arrayContaining([
        { label: "Durée", value: "40 min" },
        { label: "Activité", value: "Vélo" },
      ]),
    );
  });

  it("ne plante pas si metadata.segments est absent (ligne historique inattendue)", () => {
    const view = CardioWorkoutEngine.toSessionView!({
      discipline: "cardio",
      name: "Vélo — 40 min",
      duration_minutes: 40,
      metadata: { activity: "Vélo" },
    });
    expect(view.segments).toEqual([]);
  });
});

describe("CardioWorkoutEngine — modèle métier de la répétition (lot V4)", () => {
  it("repMetricKeysFor décrit la répétition dans le vocabulaire de l'activité", () => {
    const keys = CardioWorkoutEngine.repMetricKeysFor!;
    expect(keys("Rameur")).toEqual([
      "distance_m",
      "duration_s",
      "pace_per_500m",
      "watts",
      "stroke_rate_spm",
      "heart_rate_bpm",
    ]);
    // Lot V6 : le tapis a sa propre identité — vitesse/allure/FC au
    // premier plan, l'inclinaison reste disponible mais en dernier.
    expect(keys("Tapis de course")).toEqual([
      "speed_kmh",
      "pace_min_per_km",
      "heart_rate_bpm",
      "incline_pct",
    ]);
    expect(keys("Marche inclinée 2/3")).toContain("incline_pct");
    // "Marche sur tapis" reste une marche : l'inclinaison garde son rang.
    expect(keys("Marche sur tapis")).toEqual(["speed_kmh", "incline_pct", "heart_rate_bpm"]);
    // Lot V7 : le vélo raconte une sortie — vitesse/cadence/puissance/FC
    // par kilomètre, la résistance en réglage, la distance portée par le
    // numéro du km. L'Assault Bike (testé avant) garde son modèle propre.
    expect(keys("Vélo")).toEqual([
      "speed_kmh",
      "cadence_rpm",
      "watts",
      "heart_rate_bpm",
      "resistance",
    ]);
    expect(keys("Assault Bike")).toEqual([
      "distance_m",
      "watts",
      "calories_estimate",
      "heart_rate_bpm",
    ]);
    // Activité inconnue : repli honnête distance + durée, jamais rien.
    expect(keys("Machine mystère")).toEqual(["distance_m", "duration_min"]);
  });
});
