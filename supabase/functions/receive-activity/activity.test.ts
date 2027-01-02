import { describe, expect, it } from "vitest";
import { mergeActivity, readActivity, summary, type ActivityDay } from "./activity.ts";

/** 4 mai 2030, 20 h à Paris. */
const NOW = new Date("2030-05-04T18:00:00Z");
const day = (
  date: string,
  steps: number | null,
  resting_hr: number | null,
  hrv_ms: number | null,
) => ({ date, steps, resting_hr, hrv_ms }) satisfies ActivityDay;
const FULL = {
  pas: "9 120\n11\u202f004 pas\n8432.4",
  date_pas: "2 mai 2030 à 00:00\n3 mai 2030 à 00:00\n4 mai 2030 à 00:00",
  pouls: "58 bpm\n57,4 battements/min",
  date_pouls: "2030-05-03T00:00:00+02:00\n2030-05-04T00:00:00+02:00",
  variabilite: "45.2 ms",
  date_variabilite: "4 mai 2030 à 07:12",
};

describe("lire l'envoi", () => {
  it("trois relevés, chacun à son jour, dans les formats de l'iPhone", () => {
    expect(readActivity(FULL, NOW)).toEqual({
      days: [
        day("2030-05-02", 9120, null, null),
        day("2030-05-03", 11004, 58, null),
        day("2030-05-04", 8432, 57, 45),
      ],
      problems: [],
    });
  });

  it("minuit à Paris reste le jour de l'iPhone, même si le serveur est encore la veille", () => {
    const late = new Date("2030-05-04T22:30:00Z");
    const body = { pas: 12, date_pas: "2030-05-05T00:00:00+02:00" };
    expect(readActivity(body, late).days).toEqual([day("2030-05-05", 12, null, null)]);
  });

  it("des pas non groupés par jour sont refusés, pas additionnés ; le reste entre", () => {
    const { days, problems } = readActivity(
      { ...FULL, pas: "500\n700", date_pas: "4 mai 2030 à 09:00\n4 mai 2030 à 10:00" },
      NOW,
    );
    expect(problems.join()).toContain("Grouper par : Jour");
    expect(days.at(-1)).toEqual(day("2030-05-04", null, 57, 45));
  });

  it("plusieurs variabilités le même jour font une moyenne", () => {
    const body = {
      variabilite: "40\n50",
      date_variabilite: "4 mai 2030 à 02:00\n4 mai 2030 à 05:00",
    };
    expect(readActivity(body, NOW).days[0].hrv_ms).toBe(45);
  });

  it("une autre unité ou une valeur absurde se dit, elle ne se devine pas", () => {
    for (const pouls of ["58 kg", "900", "Pouls"]) {
      const { days, problems } = readActivity({ pouls, date_pouls: "4 mai 2030" }, NOW);
      expect(days).toEqual([]);
      expect(problems[0]).toContain("illisible");
    }
  });

  it("valeurs et dates qui ne vont pas par deux", () => {
    expect(readActivity({ pouls: "58" }, NOW).problems[0]).toContain("« date_pouls »");
  });

  it("ni le futur, ni un vieux relevé, ni un zéro", () => {
    const body = {
      pas: "10\n20\n0",
      date_pas: "9 mai 2030\n1er janvier 2030\n4 mai 2030",
    };
    expect(readActivity(body, NOW).days).toEqual([]);
  });
});

describe("ce qui change en base", () => {
  it("les pas montent, ne redescendent jamais", () => {
    const sent = [day("2030-05-02", 300, null, null), day("2030-05-04", 8432, null, null)];
    const known = [day("2030-05-02", 9120, null, null), day("2030-05-04", 5000, 57, 45)];
    expect(mergeActivity(sent, known, NOW)).toEqual([day("2030-05-04", 8432, 57, 45)]);
  });

  it("un champ vide n'efface rien, et un jour manqué se remplit", () => {
    const sent = [day("2030-05-03", null, 58, null), day("2030-05-04", null, 56, null)];
    expect(mergeActivity(sent, [day("2030-05-04", 8432, 57, 45)], NOW)).toEqual([
      day("2030-05-03", null, 58, null),
      day("2030-05-04", 8432, 56, 45),
    ]);
  });

  it("avant hier, une moyenne connue ne bouge plus", () => {
    const sent = [day("2030-05-02", null, 70, 30)];
    expect(mergeActivity(sent, [day("2030-05-02", null, 58, null)], NOW)).toEqual([
      day("2030-05-02", null, 58, 30),
    ]);
  });

  it("le même envoi deux fois n'écrit rien", () => {
    const { days } = readActivity(FULL, NOW);
    expect(mergeActivity(days, days, NOW)).toEqual([]);
  });
});

describe("la phrase du dernier envoi", () => {
  it("dit le dernier jour, puis ce qui reste à corriger", () => {
    const { days } = readActivity(FULL, NOW);
    expect(summary(days, ["À corriger."]).replace(/\s/g, " ")).toBe(
      "Le 4 mai : 8 432 pas, pouls 57, variabilité 45 ms. À corriger.",
    );
  });
  it("un envoi vide parle de l'iPhone verrouillé", () => {
    expect(summary([], [])).toContain("verrouillé");
  });
});
