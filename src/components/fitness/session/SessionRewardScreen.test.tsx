// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Fight, StatChange } from "@/lib/fitness/rpg/playerCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  session: { ready: true, fight: null, changes: [] } as {
    ready: boolean;
    fight: unknown;
    changes: unknown[];
  },
}));
vi.mock("@/hooks/usePlayerCard", () => ({ useSessionFight: () => h.session }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { email: "nathan@x.fr" } }) }));
vi.mock("@/hooks/useProfile", () => ({
  useProfile: () => ({ pseudo: "Nathan", avatarUrl: null }),
}));

import { SessionRewardScreen } from "./SessionRewardScreen";

const FIGHT = {
  name: "Dos",
  ghostDate: "2026-12-18",
  rounds: [],
  wins: 3,
  draws: 1,
  losses: 0,
  result: "V",
  drawStreak: 0,
} as unknown as Fight;
const CHANGE = {
  group: "dos",
  before: 66,
  after: 67,
  broke: false,
  lockedAfter: false,
  gaugeAfter: 1,
  needAfter: 8,
} as unknown as StatChange;

let container: HTMLDivElement;
let root: Root;
const onContinue = vi.fn();

beforeEach(() => {
  h.session = { ready: true, fight: null, changes: [] };
  onContinue.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = (recordCount = 0, onResume?: () => void) =>
  act(() =>
    root.render(
      <SessionRewardScreen
        workoutId="w1"
        recordCount={recordCount}
        onContinue={onContinue}
        onResume={onResume}
      />,
    ),
  );
const text = () => document.body.textContent ?? "";

describe("SessionRewardScreen — la fin de séance, sans attendre le serveur", () => {
  it("avec un fantôme : le verdict, la carte et les records, jamais d'XP ni de grade", () => {
    h.session = { ready: true, fight: FIGHT, changes: [CHANGE] };
    render(2);
    expect(text()).toContain("VICTOIRE");
    expect(text()).toContain("66 → 67");
    expect(text()).toContain("2 records battus dans cette séance");
    expect(text()).not.toMatch(/\bXP\b|grade|\brang\b|synchronisation/i);
  });

  it("sans fantôme (cours, première fois) : séance terminée, et ce qu'elle a fait bouger", () => {
    h.session = { ready: true, fight: null, changes: [CHANGE] };
    render();
    expect(text()).toContain("Séance terminée");
    expect(text()).toContain("66 → 67");
    expect(text()).not.toContain("record");
  });

  it("séance pas encore relue sur l'appareil : ni verdict ni trophée prématuré, mais on peut continuer", () => {
    h.session = { ready: false, fight: null, changes: [] };
    render();
    expect(text()).not.toContain("Séance terminée");
    act(() => document.body.querySelector("button")!.click());
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("terminée par erreur (31/12/2026) : « Reprendre la séance » est là, sous « Continuer »", () => {
    const onResume = vi.fn();
    render(0, onResume);
    const resume = [...document.body.querySelectorAll("button")].at(-1)!;
    expect(resume.textContent).toContain("Pas fini ? Reprendre la séance");
    act(() => resume.click());
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onContinue).not.toHaveBeenCalled();
  });

  it("notée après coup : rien à reprendre", () => {
    render();
    expect(text()).not.toContain("Reprendre");
  });
});
