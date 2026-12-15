// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { GhostFightPanel } from "./GhostFightPanel";
import { GhostDuelStrip } from "@/components/fitness/exerciseCard/GhostDuelStrip";
import type { Fight } from "@/lib/fitness/rpg/playerCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
const text = () => (container.textContent ?? "").replace(/[\u202f\u00a0]/g, " ");

const DRAW: Fight = {
  workoutId: "w2",
  date: "2026-12-15",
  name: "Épaule",
  ghostWorkoutId: "w1",
  ghostDate: "2026-12-08",
  rounds: [
    {
      name: "Shoulder press",
      group: "epaules",
      me: { points: 800, weight: 60, reps: 10, sets: 3 },
      ghost: { points: 800, weight: 60, reps: 10, sets: 3 },
      result: "draw",
    },
  ],
  wins: 0,
  draws: 1,
  losses: 0,
  result: "N",
  drawStreak: 6,
};

describe("GhostFightPanel", () => {
  it("un nul : le verdict, la série de nuls et ce qu'il faut pour gagner", () => {
    act(() =>
      root.render(
        <GhostFightPanel
          fight={DRAW}
          pseudo="Nathan"
          avatarUrl={null}
          changes={[
            {
              group: "epaules",
              before: 70,
              after: 70,
              broke: false,
              gaugeAfter: 15,
              needAfter: 15,
              lockedAfter: true,
            },
          ]}
        />,
      ),
    );
    expect(text()).toContain("ton fantôme du 08/12");
    expect(text()).toContain("MATCH NUL");
    expect(text()).toContain("6e nul d'affilée");
    expect(text()).toContain("800");
    expect(text()).toContain("60 kg × 10");
    expect(container.querySelector('[aria-label="palier à percer"]')).not.toBeNull();
  });

  it("une victoire perce le palier et le dit", () => {
    act(() =>
      root.render(
        <GhostFightPanel
          fight={{
            ...DRAW,
            result: "V",
            wins: 1,
            draws: 0,
            drawStreak: 0,
            rounds: [
              {
                ...DRAW.rounds[0],
                result: "win",
                me: { points: 820, weight: 60, reps: 11, sets: 3 },
              },
            ],
          }}
          pseudo="Nathan"
          avatarUrl={null}
          changes={[
            {
              group: "epaules",
              before: 70,
              after: 71,
              broke: true,
              gaugeAfter: 0,
              needAfter: 15,
              lockedAfter: false,
            },
          ]}
        />,
      ),
    );
    expect(text()).toContain("VICTOIRE");
    expect(text()).toContain("70 → 71");
    expect(text()).toContain("palier percé");
  });
});

describe("GhostDuelStrip", () => {
  it("affiche le fantôme, ton score et la marque à battre", () => {
    act(() =>
      root.render(
        <GhostDuelStrip
          current={[{ weight: 60, reps: 10, completed: true }]}
          ghostSets={[{ weight: 60, reps: 10 }]}
          ghostDate="2026-12-08"
        />,
      ),
    );
    expect(text()).toContain("Fantôme du 08/12");
    expect(text()).toContain("Égalité");
    expect(text()).toContain("820 pts");
    expect(text()).toContain("60 kg × 11");
  });
});
