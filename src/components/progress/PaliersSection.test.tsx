import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PaliersSection } from "./PaliersSection";
import type { PlayerCardModel, PlayerStat } from "@/lib/fitness/rpg/playerCard";

const stat = (over: Partial<PlayerStat>): PlayerStat => ({
  group: "pec",
  value: 85,
  value30: 82,
  gauge: 0,
  need: 28,
  locked: true,
  reserve: 3,
  palier: { at: 85, weeks: 22, weeksNeeded: 24, marks: 16, marksNeeded: 12 },
  ...over,
});
const text = (over: Partial<PlayerStat> = {}) =>
  renderToStaticMarkup(
    <PaliersSection
      card={{ stats: { pec: stat(over) } } as unknown as PlayerCardModel}
      groups={["pec"]}
    />,
  )
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

describe("PaliersSection", () => {
  it("dit ce qui manque et ce qui attend en réserve", () => {
    expect(text()).toContain("encore 2 semaines");
    expect(text()).toContain("22 semaines sur 24, 16 marques sur 12");
    expect(text()).toContain("3 points en réserve");
  });

  it("le dit aussi quand tout est rempli, ou quand il n'y a plus de palier", () => {
    const ready = { at: 80, weeks: 22, weeksNeeded: 16, marks: 9, marksNeeded: 8 };
    expect(text({ value: 77, locked: false, reserve: 0, palier: ready })).toContain(
      "conditions remplies",
    );
    expect(text({ value: 97, locked: false, reserve: 0, palier: null })).toContain("tous passés");
  });
});
