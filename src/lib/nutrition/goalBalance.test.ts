import { describe, expect, it } from "vitest";
import { goalBalance } from "./goalBalance";

describe("goalBalance", () => {
  it("il reste, ou c'est dépassé, jamais les deux", () => {
    expect(goalBalance(150, 90.4)).toMatchObject({ left: 60, over: 0 });
    expect(goalBalance(2000, 2092)).toEqual({ left: 0, over: 92, ratio: 1 });
    expect(goalBalance(150, 150)).toEqual({ left: 0, over: 0, ratio: 1 });
  });

  it("la part remplie va de 0 à 1", () => {
    expect(goalBalance(2000, 1000).ratio).toBe(0.5);
    expect(goalBalance(2000, 0).ratio).toBe(0);
    expect(goalBalance(0, 10).ratio).toBe(0);
  });
});
