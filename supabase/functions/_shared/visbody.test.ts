import { afterEach, describe, expect, it, vi } from "vitest";
import {
  chromiumPdf,
  FAKE_FIGURES,
  FAKE_TAKEN_AT,
  fakeScanPages,
  fakeScanPdf,
  type Words,
} from "./fakeScan.ts";
import { readPdfText } from "./pdf-text.ts";
import { readScan, scanAnalysis, scanDay } from "./visbody.ts";

afterEach(() => vi.restoreAllMocks());

describe("readPdfText — le texte d'un PDF de Chromium, à sa place", () => {
  it("suit les échelles de la page et rend chaque caractère de la police", async () => {
    const pdf = chromiumPdf([[[40, 100, "Évaluation : 12.5°"]], [[379.3, 413.2, "95.0"]]]);
    const [first, second] = await readPdfText(pdf);
    expect(first).toMatchObject({ page: 1, text: "Évaluation : 12.5°" });
    expect(second).toMatchObject({ page: 2, text: "95.0" });
    expect(second.left).toBeCloseTo(379.3, 1);
    expect(second.baseline).toBeCloseTo(413.2, 1);
    expect(second.size).toBeCloseTo(7.2, 1);
    // Trois pas de 7, puis le dernier caractère.
    expect(second.width).toBeCloseTo((21 + 12 * 0.55) * 0.6, 1);
  });

  it("rend une liste vide pour un PDF venu d'ailleurs", async () => {
    expect(await readPdfText(chromiumPdf([[[40, 100, "Note 84"]]], "Word"))).toEqual([]);
    expect(await readPdfText(new TextEncoder().encode("<html>"))).toEqual([]);
  });
});

describe("readScan — le rapport Visbody", () => {
  it.each(["fr", "en"] as const)(
    "lit les 53 chiffres (%s), jamais ceux d'avant",
    async (language) => {
      const scan = await readScan(fakeScanPdf(language));
      expect(scan?.takenAt).toBe(FAKE_TAKEN_AT);
      expect(scan?.figures).toEqual(FAKE_FIGURES);
      expect(Object.keys(scan!.spots).sort()).toEqual(Object.keys(FAKE_FIGURES).sort());
    },
  );

  it("dit où chaque chiffre est écrit", async () => {
    const { spots } = (await readScan(fakeScanPdf()))!;
    const [page, left, top, width, height] = spots.waist!;
    expect([page, left]).toEqual([3, 379.3]);
    // La boîte entoure le texte, posé à 414,0 points du haut.
    expect(top).toBeGreaterThan(405);
    expect(top + height).toBeGreaterThan(414);
    expect(width).toBeGreaterThan(12);
    expect(spots.body_score![0]).toBe(1);
    expect(spots.posture_score![0]).toBe(2);
  });

  it("un rapport d'une seule page garde ce qu'il contient", async () => {
    const scan = await readScan(chromiumPdf([fakeScanPages()[0]]));
    expect(Object.keys(scan!.figures)).toHaveLength(28);
    expect(scan!.figures.weight).toBe(FAKE_FIGURES.weight);
    expect(scan!.figures).not.toHaveProperty("waist");
  });

  it("un chiffre ambigu manque : il ne se devine pas", async () => {
    const [composition, posture, tapes] = fakeScanPages();
    const twice: Words = [130, 406.9, "21.4"];
    const scan = await readScan(chromiumPdf([[...composition, twice], posture, tapes]));
    expect(scan!.figures).not.toHaveProperty("body_fat");
    expect(Object.keys(scan!.figures)).toHaveLength(52);
  });

  it("connaît l'ancien nom du ratio d'eau", async () => {
    const pages = fakeScanPages();
    pages[0] = pages[0].flatMap(([left, baseline, text]): Words[] =>
      text === "Ratio ECW/TBW"
        ? [
            [left, baseline - 5.7, "Ratio de l'eau"],
            [left, baseline + 6.9, "extracellulaire (LEC)"],
          ]
        : [[left, baseline, text]],
    );
    expect((await readScan(chromiumPdf(pages)))!.figures).toEqual(FAKE_FIGURES);
  });

  it("un autre document n'est pas un scan", async () => {
    const invoice = chromiumPdf([
      [
        [40, 100, "Facture"],
        [40, 120, "2030-05-04 09:15:30"],
      ],
    ]);
    expect(await readScan(invoice)).toBeNull();
  });

  it("un rapport abîmé se dit dans les journaux, sans faire tomber la lecture", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const pdf = fakeScanPdf();
    expect(await readScan(pdf.slice(0, pdf.length / 2))).toBeNull();
    expect(logged).toHaveBeenCalledOnce();
  });
});

describe("scanAnalysis — ce que l'app en garde", () => {
  const scan = { takenAt: FAKE_TAKEN_AT, figures: FAKE_FIGURES, spots: {} };

  it("tous les chiffres dans le scan, et dans les mesures ceux que Corps suit", () => {
    const { summary, modules } = scanAnalysis(scan);
    expect(summary).toBe(
      "Scan du 4 mai 2030, 53 chiffres lus : 80,1 kg, 19 % de gras, 61,7 kg de muscle, posture 83 sur 100.",
    );
    expect(modules.scan).toEqual([{ taken_at: FAKE_TAKEN_AT, figures: FAKE_FIGURES, spots: {} }]);
    expect(modules.body).toEqual([
      {
        date: "2030-05-04",
        weight: 80.1,
        muscle_mass: 61.7,
        neck: 38.9,
        chest: 103.2,
        waist: 91.3,
        hips: 101.8,
        left_arm: 34.1,
        right_arm: 34.6,
        left_thigh: 59.2,
        right_thigh: 59.9,
      },
    ]);
  });

  it("le gras du scanner n'entre pas dans la courbe de la balance", () => {
    expect(scanAnalysis(scan).modules.body[0]).not.toHaveProperty("body_fat");
  });

  it("un rapport incomplet ne parle que de ce qu'il dit", () => {
    const { summary } = scanAnalysis({ ...scan, figures: { posture_score: 83 } });
    expect(summary).toBe("Scan du 4 mai 2030, 1 chiffre lu : posture 83 sur 100.");
  });

  it("le premier du mois s'écrit « 1er »", () => {
    expect(scanDay("2030-08-01 10:00:00")).toBe("1er août 2030");
  });
});
