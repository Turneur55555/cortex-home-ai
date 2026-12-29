// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { WeeklyReport } from "@/lib/fitness/weeklyReport";
import { WeekShareCard } from "./WeekShareCard";

/**
 * La carte partageable d'une semaine : que des faits du bilan. Chaque bloc n'apparaît que si son fait
 * existe — ce qui part sur les réseaux ne doit jamais contenir un « 0 kg » ou un « +0 % » inventé.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function makeReport(over: Partial<WeeklyReport> = {}): WeeklyReport {
  return {
    weekStart: "2026-09-21",
    weekNumber: 39,
    range: "21 au 27 septembre",
    headline: "Ta meilleure semaine",
    sessions: 5,
    others: null,
    plannedSessions: 5,
    sets: 68,
    volumeKg: 18420,
    minutes: 250,
    previousVolumeKg: 13640,
    volumeDeltaPercent: 35,
    records: [
      { key: "squat", name: "Squat", weight: 120, previousWeight: 115 },
      { key: "rowing", name: "Rowing barre", weight: 75, previousWeight: 72.5 },
    ],
    sentence: "Rythme tenu : 5 séances sur 5, et 2 records battus.",
    ...over,
  };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = (report: WeeklyReport) =>
  act(() => root.render(<WeekShareCard report={report} families={[]} />));
const text = () => (container.textContent ?? "").replace(/\u00a0/g, " ");

describe("WeekShareCard — les faits du bilan, tels quels", () => {
  it("titre, chiffres et records", () => {
    show(makeReport());
    const t = text();
    expect(t).toContain("Semaine 39");
    expect(t).toContain("21 au 27 septembre");
    expect(t).toContain("Ta meilleure semaine");
    expect(t).toContain("18 tsoulevées");
    expect(t).toContain("68séries");
    expect(t).toContain("4 h 10à la salle");
    expect(t).toContain("2 records battus");
    expect(t).toContain("Squat120 kg");
  });

  it("une semaine sans rien de remarquable ne s'invente pas de titre", () => {
    show(makeReport({ headline: "Ta semaine", records: [] }));
    expect(text()).not.toContain("Ta semaine");
  });

  it("un volume nul n'est jamais écrit « 0 kg », une durée inconnue n'est pas affichée", () => {
    show(makeReport({ volumeKg: 0, minutes: null, records: [] }));
    expect(text()).not.toContain("soulevées");
    expect(text()).not.toContain("à la salle");
    expect(text()).toContain("68séries");
  });

  it("une baisse ne se partage pas, une comparaison non plus", () => {
    show(makeReport({ volumeDeltaPercent: -12 }));
    expect(text()).not.toMatch(/12\s?%/);
  });

  describe("records", () => {
    it("aucun record : pas de bloc", () => {
      show(makeReport({ records: [] }));
      expect(container.querySelector('[aria-label="Records battus"]')).toBeNull();
    });

    it("un seul : singulier", () => {
      show(
        makeReport({
          records: [{ key: "squat", name: "Squat", weight: 120, previousWeight: 115 }],
        }),
      );
      expect(text()).toContain("1 record battu");
      expect(text()).not.toContain("1 records");
    });

    it("au plus trois sont nommés, le reste est compté — une carte, pas une liste", () => {
      const records = ["A", "B", "C", "D", "E"].map((name) => ({
        key: name,
        name,
        weight: 50,
        previousWeight: 45,
      }));
      show(makeReport({ records }));
      expect(container.querySelectorAll('[aria-label="Records battus"] li')).toHaveLength(3);
      expect(text()).toContain("5 records battus");
      expect(text()).toContain("et 2 autres");
    });
  });
});
