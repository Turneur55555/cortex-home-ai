import { describe, expect, it } from "vitest";
import { formatPace } from "./pace";

describe("formatPace", () => {
  it("formats a decimal min/km pace as mm:ss /km", () => {
    expect(formatPace(5.5)).toBe("5:30 /km");
    expect(formatPace(4)).toBe("4:00 /km");
    expect(formatPace(6.25)).toBe("6:15 /km");
  });

  it("returns a placeholder for invalid paces", () => {
    expect(formatPace(0)).toBe("—");
    expect(formatPace(-1)).toBe("—");
    expect(formatPace(NaN)).toBe("—");
  });
});
