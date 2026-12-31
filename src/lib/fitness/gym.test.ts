import { describe, expect, it } from "vitest";
import { knownGym, usualGym } from "./gym";

const TODAY = "2026-12-31";
const at = (date: string, name: string, gym_location: string | null, more = {}) => ({
  id: `${date}-${name}`,
  date,
  name,
  gym_location,
  status: "completed",
  discipline: "muscu",
  ...more,
});

describe("knownGym", () => {
  it("« Salle inconnue » et les séances importées d'Apple Santé ne disent pas où", () => {
    expect(knownGym("On Air")).toBe("On Air");
    for (const none of ["Salle inconnue", "Apple Health", "", null, undefined]) {
      expect(knownGym(none)).toBeNull();
    }
  });
});

describe("usualGym — la salle d'une séance qui démarre sans dire où", () => {
  it("celle de la même séance, sinon la dernière notée", () => {
    const workouts = [
      at("2026-12-30", "Pectoraux", "Salle inconnue"),
      at("2026-12-26", "Full body", "On Air"),
      at("2026-12-20", "Dos", "Keep Cool"),
    ];
    expect(usualGym(workouts, "dos ", TODAY)).toBe("Keep Cool");
    expect(usualGym(workouts, "Pectoraux", TODAY)).toBe("On Air");
  });

  it("deux séances le même jour : la dernière corrigée fait foi", () => {
    const workouts = [
      at("2026-12-26", "Dos", "Keep Cool", { created_at: "2026-12-26T08:00:00Z" }),
      at("2026-12-26", "Dos", "On Air", { created_at: "2026-12-26T18:00:00Z" }),
    ];
    expect(usualGym(workouts, "Dos", TODAY)).toBe("On Air");
  });

  it("ni une vieille habitude, ni le futur, ni un cours : rien ne s'invente", () => {
    const workouts = [
      at("2026-10-27", "Dos", "Keep Cool"),
      at("2027-01-02", "Dos", "Maison"),
      at("2026-12-28", "Lagree", "Keep Cool", { discipline: "guided" }),
      at("2026-12-31", "Dos", "Maison", { status: "active" }),
    ];
    expect(usualGym(workouts, "Dos", TODAY)).toBeNull();
  });
});
