import { describe, expect, it } from "vitest";
import { freshnessLabel, writtenDay } from "./dates";

describe("freshnessLabel", () => {
  const now = new Date(2026, 2, 28, 18, 30);
  const at = (day: number, hour: number) => new Date(2026, 2, day, hour).toISOString();

  it("dit le jour, et le matin quand c'est ce matin", () => {
    expect(freshnessLabel(at(28, 7), now)).toBe("Ce matin");
    expect(freshnessLabel(at(28, 13), now)).toBe("Aujourd'hui");
    expect(freshnessLabel(at(27, 7), now)).toBe("Hier");
    expect(freshnessLabel(at(23, 7), now)).toBe("23 mars");
  });
});

describe("writtenDay", () => {
  const long = { weekday: "long", day: "numeric", month: "long" } as const;

  it("le premier du mois s'écrit « 1er », les autres jours en chiffres", () => {
    expect(writtenDay("2027-01-01", long)).toBe("vendredi 1er janvier");
    expect(writtenDay("2027-01-11", long)).toBe("lundi 11 janvier");
    expect(writtenDay("2027-01-01", { day: "numeric", month: "short" })).toBe("1er janv.");
    expect(writtenDay("2027-01-01", { dateStyle: "long" })).toBe("1er janvier 2027");
    expect(writtenDay("2027-01-01", { day: "numeric" })).toBe("1er");
    expect(writtenDay("2027-01-01", { weekday: "short", day: "numeric" })).toBe("ven. 1er");
  });

  it("ne touche ni à l'heure ni aux mois sans jour", () => {
    const at = new Date(2027, 0, 2, 1, 5);
    expect(
      writtenDay(at, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }),
    ).toMatch(/^2 janvier à 01:05$/);
    expect(writtenDay("2027-01-01", { month: "long" })).toBe("janvier");
  });

  it("une date illisible ne fait pas tomber l'écran", () => {
    expect(() => writtenDay("", long)).not.toThrow();
  });
});
