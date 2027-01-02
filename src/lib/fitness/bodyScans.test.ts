import { describe, expect, it } from "vitest";
import {
  figureCount,
  figureWithUnit,
  formatFigure,
  proofFrame,
  SCAN_TABS,
  scanCells,
  scanColumn,
  type BodyScan,
  type ScanTab,
} from "./bodyScans";
import { FAKE_FIGURES, fakeScanPdf } from "../../../supabase/functions/_shared/fakeScan.ts";
import { readScan, type ScanFigure } from "../../../supabase/functions/_shared/visbody.ts";

const scan = (date: string, figures: BodyScan["figures"]): BodyScan => ({
  id: date,
  takenAt: `${date}T11:00:00`,
  figures,
  spots: {},
  storagePath: `u1/${date}.pdf`,
});
const figuresOf = (tab: ScanTab) =>
  SCAN_TABS[tab].groups.flatMap((group) => group.rows.map(({ figure }) => figure));

describe("les lignes du tableau", () => {
  it("les trois pages du rapport y sont en entier, chaque chiffre une seule fois", () => {
    const all = [...figuresOf("composition"), ...figuresOf("tapes"), ...figuresOf("posture")];
    expect([...all].sort()).toEqual(Object.keys(FAKE_FIGURES).sort());
  });

  it("les comptes des onglets", () => {
    expect([figureCount("composition"), figureCount("tapes"), figureCount("posture")]).toEqual([
      28, 14, 11,
    ]);
  });

  it("l'essentiel ne montre que des chiffres du rapport", () => {
    expect(figuresOf("main").every((figure) => figure in FAKE_FIGURES)).toBe(true);
  });
});

describe("scanCells — les cases d'une ligne", () => {
  const scans = [
    scan("2030-01-01", { waist: 90, weight: 80 }),
    scan("2030-02-01", { waist: 92 }),
    scan("2030-03-01", { waist: 98, weight: 80 }),
  ];
  const heats = (figure: ScanFigure, from = scans) =>
    scanCells(from, figure).map((cell) => cell && cell.heat);

  it("la plus haute brille, la plus basse est éteinte", () => {
    expect(heats("waist")).toEqual([0, 1, 4]);
  });

  it("un chiffre absent laisse un vide, des valeurs égales restent neutres", () => {
    expect(heats("weight")).toEqual([0, null, 0]);
    expect(scanCells(scans, "weight")[1]).toBeNull();
    expect(heats("neck")).toEqual([null, null, null]);
  });

  it("une cuisse mesurée en short large ne se compare pas, et n'écrase pas les autres", () => {
    const thighs = [60, 68, 62].map((left_thigh, i) =>
      scan(`2030-0${i + 1}-01`, { left_thigh, waist: left_thigh + 30 }),
    );
    expect(heats("left_thigh", thighs)).toEqual([0, null, 4]);
    expect(scanCells(thighs, "left_thigh")[1]).toMatchObject({ value: 68, heat: null });
    // Huit centimètres de taille en plus, eux, se comparent.
    expect(heats("waist", thighs)).toEqual([0, 4, 1]);
  });
});

describe("écrire un chiffre", () => {
  const clean = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

  it("comme dans le rapport, avec une virgule", () => {
    expect(formatFigure(91)).toBe("91");
    expect(formatFigure(0.402)).toBe("0,402");
    expect(clean(formatFigure(1810.4))).toBe("1 810,4");
    expect(formatFigure(-1)).toBe("−1");
  });

  it("l'unité se colle ou se détache", () => {
    expect(figureWithUnit(91, { unit: "cm" })).toBe("91\u00a0cm");
    expect(figureWithUnit(19.3, { unit: "%" })).toBe("19,3\u00a0%");
    expect(figureWithUnit(83, { unit: "/100" })).toBe("83/100");
    expect(figureWithUnit(-1, { unit: "°" })).toBe("−1°");
    expect(figureWithUnit(4, { unit: "" })).toBe("4");
  });

  it("le jour et le mois d'une colonne", () => {
    expect(scanColumn({ takenAt: "2030-08-01T10:00:00" })).toEqual({ day: "1er", month: "août" });
  });
});

describe("proofFrame — ce qui se montre du PDF", () => {
  it("contient le chiffre et son libellé, pour les 53", async () => {
    const { spots } = (await readScan(fakeScanPdf()))!;
    for (const figure of Object.keys(FAKE_FIGURES) as ScanFigure[]) {
      const [, left, top, width, height] = spots[figure]!;
      const frame = proofFrame(figure, spots[figure]!);
      expect(left, figure).toBeGreaterThanOrEqual(frame.left);
      expect(left + width, figure).toBeLessThanOrEqual(frame.left + frame.width);
      expect(top, figure).toBeGreaterThan(frame.top);
      expect(top + height, figure).toBeLessThan(frame.top + frame.height);
      expect(frame.height, figure).toBeLessThan(120);
    }
    // Le libellé d'un tour est à 251 points du bord, celui d'une ligne de composition à 16.
    expect(proofFrame("waist", spots.waist!).left).toBeLessThan(251);
    expect(proofFrame("body_fat", spots.body_fat!).left).toBeLessThan(16);
    // Le titre des silhouettes est à 153 points du haut.
    expect(proofFrame("fat_left_leg", spots.fat_left_leg!).top).toBeLessThan(148);
  });
});
