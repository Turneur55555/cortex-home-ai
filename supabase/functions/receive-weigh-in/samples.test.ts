import { describe, expect, it } from "vitest";
import * as manual from "../../../src/lib/fitness/weightLog";
import {
  parseKg,
  parsePercent,
  readSamples,
  summary,
  WEIGHT_MAX_KG,
  WEIGHT_MIN_KG,
  weighInsToAdd,
} from "./samples.ts";
import { BadShortcut, parseMoment } from "../_shared/shortcut.ts";

const PARIS = "Europe/Paris";
/** 26/12/2026, 07:12 à Paris. */
const MORNING = "2026-12-26T06:12:00.000Z";

const read = (body: Record<string, unknown>) => readSamples(body, "poids", "date", parseKg, PARIS);

describe("lire ce que l'iPhone envoie", () => {
  it("un poids, virgule ou point, au dixième", () => {
    expect(parseKg("74,3")).toBe(74.3);
    expect(parseKg("74.30000305175781")).toBe(74.3);
    expect(parseKg("71,55 kg")).toBe(71.6);
  });

  it("jamais un poids deviné : autre unité, valise ou texte", () => {
    for (const text of ["164 lb", "12,4", "450", "Poids", ""]) expect(parseKg(text)).toBeNull();
  });

  it("mêmes bornes que la saisie à la main", () => {
    expect([WEIGHT_MIN_KG, WEIGHT_MAX_KG]).toEqual([manual.WEIGHT_MIN_KG, manual.WEIGHT_MAX_KG]);
  });

  it("une masse grasse, en pourcentage ou en fraction", () => {
    expect(parsePercent("17,5 %")).toBe(17.5);
    expect(parsePercent("0.175")).toBe(17.5);
    expect(parsePercent("85")).toBeNull();
  });

  it.each([
    "26 déc. 2026 à 07:12",
    "26\u00a0déc.\u00a02026 à 07:12",
    "samedi 26 décembre 2026 à 07:12:00",
    "26/12/2026 07:12",
    "26/12/2026, 07 h 12",
    "Dec 26, 2026 at 7:12\u202fAM",
    "2026-12-26T07:12:00+01:00",
    "2026-12-26 07:12:00 +0100",
    "2026-12-26T06:12:00Z",
    "2026-12-26 07:12",
  ])("la date « %s »", (text) => {
    expect(parseMoment(text, PARIS)?.toISOString()).toBe(MORNING);
  });

  it("heure d'été, 1er du mois, après-midi, jour sans heure", () => {
    expect(parseMoment("1er juil. 2026 à 07:12", PARIS)?.toISOString()).toBe(
      "2026-07-01T05:12:00.000Z",
    );
    expect(parseMoment("Jun 3, 2026 at 12:05 AM", PARIS)?.toISOString()).toBe(
      "2026-06-02T22:05:00.000Z",
    );
    expect(parseMoment("15 août 2026", PARIS)?.toISOString()).toBe("2026-08-15T10:00:00.000Z");
  });

  it("une date impossible reste illisible", () => {
    for (const text of ["", "hier", "31 février 2026", "12 machin 2026", "2026-13-02"]) {
      expect(parseMoment(text, PARIS)).toBeNull();
    }
  });

  it("plusieurs mesures, une par ligne, chacune avec sa date", () => {
    const samples = read({
      poids: "74,3\n74,1\n",
      date: "26 déc. 2026 à 07:12\n25 déc. 2026 à 00:30",
    });
    expect(samples.map((s) => [s.value, s.date])).toEqual([
      [74.3, "2026-12-26"],
      [74.1, "2026-12-25"],
    ]);
  });

  it("un champ Nombre ou une liste se lisent aussi", () => {
    expect(read({ poids: 74.3, date: "2026-12-26" })).toHaveLength(1);
    expect(read({ poids: ["74,3", 74.1], date: ["2026-12-26", "2026-12-25"] })).toHaveLength(2);
  });

  it("une valise pesée ne bloque pas les autres mesures", () => {
    const samples = read({ poids: "12,4\n74,3", date: "26/12/2026 08:00\n26/12/2026 07:12" });
    expect(samples.map((s) => s.value)).toEqual([74.3]);
  });

  it("un raccourci mal réglé dit quoi corriger", () => {
    expect(() => read({ poids: "74,3" })).toThrow(BadShortcut);
    expect(() => read({ poids: "74,3" })).toThrow(
      "1 valeur(s) dans « poids » mais 0 dans « date »",
    );
    expect(() => read({ poids: "Poids", date: "26/12/2026" })).toThrow("« Poids »");
    expect(read({})).toEqual([]);
  });
});

describe("weighInsToAdd", () => {
  const now = new Date("2026-12-26T19:00:00Z");
  const at = (iso: string, value: number) => ({
    value,
    at: new Date(iso),
    date: iso.slice(0, 10),
  });
  const typed = {
    date: "2026-12-26",
    created_at: "2026-12-26T10:11:24.686187+00:00",
    source_document_id: null,
  };
  const pick = (over: Partial<Parameters<typeof weighInsToAdd>[0]>) =>
    weighInsToAdd({ weights: [], fats: [], known: [], lastSampleAt: null, now, ...over });

  it("premier envoi : une pesée par jour, la dernière du jour, dans l'ordre", () => {
    const { rows, newest } = pick({
      weights: [
        at("2026-12-26T18:00:00Z", 75.1),
        at("2026-12-26T06:12:00Z", 74.3),
        at("2026-12-24T06:00:00Z", 74),
      ],
    });
    expect(rows).toEqual([
      { date: "2026-12-24", weight: 74 },
      { date: "2026-12-26", weight: 75.1 },
    ]);
    expect(newest?.toISOString()).toBe("2026-12-26T18:00:00.000Z");
  });

  it("la masse grasse rejoint la pesée du même jour, jamais un autre", () => {
    const { rows } = pick({
      weights: [at("2026-12-26T06:12:00Z", 74.3), at("2026-12-25T06:12:00Z", 74.1)],
      fats: [at("2026-12-26T06:12:00Z", 18.2)],
    });
    expect(rows).toEqual([
      { date: "2026-12-25", weight: 74.1 },
      { date: "2026-12-26", weight: 74.3, body_fat: 18.2 },
    ]);
  });

  it("déjà traitée : elle ne revient pas, même supprimée ou corrigée dans l'app", () => {
    const { rows, newest } = pick({
      weights: [at("2026-12-26T06:12:00Z", 74.3)],
      lastSampleAt: new Date("2026-12-26T06:12:00Z"),
    });
    expect(rows).toEqual([]);
    expect(newest).toBeNull();
  });

  it("un poids saisi à la main après la mesure est gardé ; une mesure plus tardive s'ajoute", () => {
    const known = [typed];
    expect(pick({ weights: [at("2026-12-26T06:12:00Z", 74.4)], known }).rows).toEqual([]);
    expect(pick({ weights: [at("2026-12-26T18:00:00Z", 75)], known }).rows).toHaveLength(1);
  });

  it("le poids d'un scan ne retient pas la balance, même quand le PDF est arrivé le premier", () => {
    const known = [{ ...typed, source_document_id: "doc" }];
    expect(pick({ weights: [at("2026-12-26T06:12:00Z", 74.4)], known }).rows).toHaveLength(1);
  });

  it("ni une mesure trop vieille, ni la date de demain que la base refuse", () => {
    const { rows } = pick({
      weights: [
        at("2026-08-01T06:00:00Z", 73),
        { ...at("2026-12-26T23:30:00Z", 74), date: "2026-12-27" },
      ],
    });
    expect(rows).toEqual([]);
  });
});

describe("summary", () => {
  it("dit ce qui a été ajouté", () => {
    const rows = [
      { date: "2026-12-24", weight: 74 },
      { date: "2026-12-26", weight: 74.3 },
    ];
    expect(summary(rows)).toBe("2 pesées ajoutées, la dernière : 74,3 kg le 26 décembre.");
    expect(summary(rows.slice(1))).toBe("Pesée ajoutée : 74,3 kg le 26 décembre.");
    expect(summary([])).toBe("Rien de nouveau : tes pesées sont déjà dans Icortex.");
  });
});
