import { describe, expect, it } from "vitest";
import { freshnessLabel } from "./dates";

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
