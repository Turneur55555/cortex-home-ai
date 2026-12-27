import { describe, expect, it } from "vitest";
import { detectPlateau } from "./body";

const TODAY = "2026-03-28";
const rows = (...entries: Array<[string, number | null]>) =>
  entries.map(([date, weight]) => ({ date, weight }));

describe("detectPlateau", () => {
  it("quatre pesées de la même semaine ne font pas un plateau, même identiques", () => {
    expect(
      detectPlateau(
        rows(["2026-03-28", 80], ["2026-03-27", 80], ["2026-03-25", 80], ["2026-03-24", 80]),
        TODAY,
      ),
    ).toBe(false);
  });

  it("le poids stable sur deux semaines : plateau", () => {
    expect(
      detectPlateau(
        rows(["2026-03-28", 80.1], ["2026-03-23", 80], ["2026-03-18", 80.2], ["2026-03-14", 80]),
        TODAY,
      ),
    ).toBe(true);
  });

  it("le poids qui bouge, ou trop peu de pesées récentes : non", () => {
    expect(
      detectPlateau(
        rows(["2026-03-28", 81.5], ["2026-03-23", 80.6], ["2026-03-18", 80], ["2026-03-14", 79]),
        TODAY,
      ),
    ).toBe(false);
    expect(
      detectPlateau(
        rows(["2026-03-28", 80], ["2026-03-14", 80], ["2026-02-01", 80], ["2026-01-20", 80]),
        TODAY,
      ),
    ).toBe(false);
    expect(detectPlateau([], TODAY)).toBe(false);
  });
});
