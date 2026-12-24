import { describe, expect, it } from "vitest";
import { buildCardioRunSegment, buildHyroxPrepSegments, HyroxWorkoutEngine } from "./hyroxEngine";

describe("buildCardioRunSegment / buildHyroxPrepSegments — composition pour Musculation hybride", () => {
  it("buildCardioRunSegment produit un seul bloc Running de 1000 m", () => {
    const segs = buildCardioRunSegment();
    expect(segs).toHaveLength(1);
    expect(segs[0].label).toBe("Running");
    expect(segs[0].metrics?.distance_m).toBe(1000);
  });

  it("buildCardioRunSegment accepte une distance explicite", () => {
    const segs = buildCardioRunSegment(500);
    expect(segs[0].metrics?.distance_m).toBe(500);
  });

  it("buildHyroxPrepSegments : course + 2 postes représentatifs, jamais 'sets'/'poids du corps'", () => {
    const segs = buildHyroxPrepSegments("intermédiaire");
    expect(segs).toHaveLength(3);
    expect(segs[0].label).toBe("Running");
    const otherLabels = segs.slice(1).map((s) => s.label);
    expect(otherLabels.every((l) => l !== "Running")).toBe(true);
    const allStatLabels = segs.flatMap((s) => s.stats.map((st) => st.label));
    expect(allStatLabels).not.toContain("Séries");
    expect(allStatLabels).not.toContain("poids du corps");
  });

  it("réutilise les standards HYROX par niveau (débutant < avancé en charge)", () => {
    const beginner = buildHyroxPrepSegments("débutant");
    const advanced = buildHyroxPrepSegments("avancé");
    // Même structure (3 blocs), valeurs différentes par niveau — preuve que
    // strengthEngine ne réimplémente aucun standard, il compose HYROX tel quel.
    expect(beginner).toHaveLength(advanced.length);
    expect(JSON.stringify(beginner)).not.toEqual(JSON.stringify(advanced));
  });
});

describe("HyroxWorkoutEngine.repMetricKeysFor — modèle métier par poste (lot V4.1, validé par Nathan)", () => {
  it("chaque poste expose exactement ses champs métier", () => {
    const keys = HyroxWorkoutEngine.repMetricKeysFor!;
    expect(keys("Sled Push")).toEqual(["charge_kg", "distance_m", "duration_s"]);
    expect(keys("Sled Pull")).toEqual(["charge_kg", "distance_m", "duration_s"]);
    expect(keys("Farmer Carry")).toEqual(["charge_kg", "distance_m", "duration_s"]);
    // Lot V8 : + temps — dans une épreuve, chaque atelier se chronomètre.
    // Lot V8.3 : répétitions AVANT charge (cadran "100 reps" en premier).
    expect(keys("Wall Balls")).toEqual(["reps", "charge_kg", "duration_s"]);
    expect(keys("Burpee Broad Jump")).toEqual(["reps", "duration_s"]);
    // Lot V8.3 : + FC en petit cadran sur les ergomètres et le Running.
    expect(keys("SkiErg")).toEqual([
      "distance_m",
      "duration_s",
      "pace_per_500m",
      "watts",
      "heart_rate_bpm",
    ]);
    expect(keys("Rameur")).toEqual([
      "distance_m",
      "duration_s",
      "pace_per_500m",
      "watts",
      "stroke_rate_spm",
      "heart_rate_bpm",
    ]);
    expect(keys("Running")).toEqual(["distance_m", "pace_min_per_km", "heart_rate_bpm"]);
  });

  it("un exercice HYROX inconnu n'est jamais réduit à une ligne nue", () => {
    expect(HyroxWorkoutEngine.repMetricKeysFor!("Exercice mystère").length).toBeGreaterThan(0);
  });

  // Lot V8.2 : 100% des postes officiels ont leur modèle métier dédié —
  // AUCUN ne tombe sur le repli générique [reps, charge_kg].
  it("les 9 postes officiels (et l'alias RowErg) ont tous un modèle dédié", () => {
    const keys = HyroxWorkoutEngine.repMetricKeysFor!;
    const generic = keys("Exercice mystère");
    for (const station of [
      "Running",
      "SkiErg",
      "Rameur",
      "RowErg",
      "Sled Push",
      "Sled Pull",
      "Farmer Carry",
      "Sandbag Lunges",
      "Burpee Broad Jump",
      "Wall Balls",
    ]) {
      expect(keys(station), station).not.toEqual(generic);
    }
    expect(keys("Sandbag Lunges")).toEqual(["charge_kg", "distance_m", "duration_s"]);
    expect(keys("RowErg")).toEqual(keys("Rameur"));
    expect(keys("Running")).toEqual(["distance_m", "pace_min_per_km", "heart_rate_bpm"]);
  });
});
