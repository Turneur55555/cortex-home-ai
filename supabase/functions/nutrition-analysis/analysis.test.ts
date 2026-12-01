import { describe, expect, it } from "vitest";
import {
  addDays,
  localDate,
  matchFood,
  parseDose,
  summarizeIntake,
  supplementNutrient,
  type MicroProfile,
} from "./analysis.ts";

// Épinards : 2,7 mg de fer /100 g, 23 kcal/100 g.
const EPINARDS: MicroProfile = { kcal100: 23, micros: { iron: 2.7 }, source: "catalog" };

/** Une journée où l'on mange 400 g d'épinards (92 kcal → 10,8 mg de fer). */
const day = (date: string, meal = "diner") => ({ name: "Epinards", calories: 92, date, meal });

describe("summarizeIntake — seules les journées complètes comptent (INVARIANTS §6.1)", () => {
  const profiles = new Map([["Epinards", EPINARDS]]);

  it("divise par le nombre de journées COMPLÈTES, pas par la période", () => {
    // 2 journées complètes, 8 journées entamées sans dîner (exclues, pas « à zéro »).
    const rows = [
      day("2026-11-23"),
      day("2026-11-26"),
      ...["17", "18", "19", "20", "21", "22", "24", "25"].map((d) =>
        day(`2026-11-${d}`, "dejeuner"),
      ),
    ];
    const s = summarizeIntake({
      rows,
      completeDates: new Set(["2026-11-23", "2026-11-26"]),
      profiles,
      supplementsDaily: {},
    });
    const iron = s.nutrients.find((n) => n.key === "iron")!;
    expect(s.completeDays).toBe(2);
    expect(s.rowsConsidered).toBe(2);
    expect(iron.intake).toBeCloseTo(10.8, 1);
    expect(iron.status).toBe("ok");
    // L'ancien calcul (÷ 10 jours, toutes lignes) affichait ~5,4 mg → « bas ».
  });

  it("aucune journée complète : aucun statut inventé", () => {
    const s = summarizeIntake({
      rows: [day("2026-11-17", "dejeuner")],
      completeDates: new Set(),
      profiles,
      supplementsDaily: {},
    });
    expect(s.completeDays).toBe(0);
    expect(s.nutrients.every((n) => n.status === "unknown")).toBe(true);
    expect(s.signals).toEqual([]);
  });

  it("aucune journée complète mais un complément suffisant : seul le complément parle", () => {
    const s = summarizeIntake({
      rows: [],
      completeDates: new Set(),
      profiles,
      supplementsDaily: { vitamin_d: 25 },
    });
    expect(s.nutrients.find((n) => n.key === "vitamin_d")!.status).toBe("ok");
    expect(s.nutrients.find((n) => n.key === "iron")!.status).toBe("unknown");
  });

  it("complément de dose inconnue : jamais « carencé » pour ce nutriment", () => {
    const s = summarizeIntake({
      rows: [day("2026-11-23")],
      completeDates: new Set(["2026-11-23"]),
      profiles,
      supplementsDaily: {},
      // « Vitamine D · 2 gélules » : l'apport réel est inconnu.
      supplementsUnquantified: new Set(["vitamin_d"]),
    });
    expect(s.nutrients.find((n) => n.key === "vitamin_d")!.status).toBe("unknown");
    // Un nutriment sans complément et absent des épinards ressort bien carencé.
    expect(s.nutrients.find((n) => n.key === "calcium")!.status).toBe("deficient");
  });

  it("couverture calculée sur les aliments des journées complètes", () => {
    const s = summarizeIntake({
      rows: [
        day("2026-11-23"),
        { name: "Plat inconnu", calories: 500, date: "2026-11-23", meal: "diner" },
      ],
      completeDates: new Set(["2026-11-23"]),
      profiles,
      supplementsDaily: {},
    });
    expect(s.coverage).toBe(0.5);
  });
});

describe("matchFood", () => {
  const foods = [
    { normalized_name: "riz blanc cuit" },
    { normalized_name: "riz" },
    { normalized_name: "poulet blanc cuit" },
  ];

  it("nom exact d'abord, sinon le plus court contenant le nom en mots entiers", () => {
    expect(matchFood("Riz", foods)?.normalized_name).toBe("riz");
    expect(matchFood("Poulet", foods)?.normalized_name).toBe("poulet blanc cuit");
  });

  it("un repas composé ne matche jamais un seul ingrédient", () => {
    expect(matchFood("Riz poulet edamame", foods)).toBeNull();
    expect(matchFood("ab", foods)).toBeNull();
  });
});

describe("compléments", () => {
  it("reconnaît le nutriment sans confondre « fer » avec un mot qui le contient", () => {
    expect(supplementNutrient("Fer bisglycinate")).toBe("iron");
    expect(supplementNutrient("Ferments lactiques")).toBeNull();
    expect(supplementNutrient("Vitamine D3")).toBe("vitamin_d");
  });

  it("une dose en gélules n'est pas chiffrable", () => {
    expect(parseDose("2 Gélules", "µg")).toBeNull();
    expect(parseDose("1 gélule", "mg")).toBeNull();
  });

  it("lit la dose dans l'unité du nutriment", () => {
    expect(parseDose("1 gélule de 25 µg", "µg")).toBe(25);
    expect(parseDose("2000 UI", "µg")).toBeNull();
    expect(parseDose("0,5 mg", "µg")).toBe(500);
    expect(parseDose("15 mg par jour", "mg")).toBe(15);
  });
});

describe("dates", () => {
  it("date de Paris, pas la date UTC", () => {
    // 30/11 à 23 h 30 UTC = 1er décembre 0 h 30 à Paris.
    expect(localDate(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12-01");
  });

  it("décalage de jours", () => {
    expect(addDays("2026-12-01", -6)).toBe("2026-11-25");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
