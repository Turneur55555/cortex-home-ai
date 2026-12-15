// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { buildPlayerCard, type PlayerCardInput } from "@/lib/fitness/rpg/playerCard";

/**
 * La carte joueur de l'Accueil (15/12/2026) : note globale, 6 stats avec jauge, radar, et la
 * marque à battre pour chaque +1, en points d'abord. Les règles sont testées dans
 * `lib/fitness/rpg/playerCard.test.ts` ; ici on vérifie ce que la carte DIT.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const holder = vi.hoisted(() => ({
  stats: undefined as unknown,
  player: { isLoading: false, card: null } as unknown,
}));

vi.mock("@/hooks/useUserStats", () => ({ useUserStats: () => ({ data: holder.stats }) }));
vi.mock("@/hooks/usePlayerCard", () => ({ usePlayerCard: () => holder.player }));
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: { id: "u1", email: "nathan@x.fr" } }),
}));
vi.mock("@/hooks/useProfile", () => ({
  useProfile: () => ({ pseudo: "Nathan", avatarUrl: null }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, ...rest }: { to: string } & Record<string, unknown>) => (
    <a href={to} {...(rest as object)} />
  ),
}));
vi.mock("@/components/rpg/RankIllustration", () => ({
  RankIllustration: ({ rankKey, label }: { rankKey: string; label: string }) => (
    <img data-testid="rank-illustration" data-rank={rankKey} alt={label} />
  ),
}));

import { ProfileHeroCard } from "./ProfileHeroCard";

let container: HTMLDivElement;
let root: Root;

/** Douze séances d'épaule recopiées à 60 kg × 10 : ÉPA bloquée au palier 50. */
function plateauInput(): PlayerCardInput {
  const workouts = [];
  const exercises = [];
  const sets = [];
  for (let i = 0; i < 12; i++) {
    const id = `w${i}`;
    workouts.push({
      id,
      date: `2026-12-${String(i + 1).padStart(2, "0")}`,
      status: "completed",
      name: "Épaule",
      discipline: "muscu",
    });
    exercises.push({ id: `${id}e`, workout_id: id, name: "Shoulder press", position: 0 });
    for (let k = 0; k < 6; k++)
      sets.push({
        exercise_id: `${id}e`,
        set_number: k + 1,
        weight: 60,
        reps: 10,
        completed: true,
      });
  }
  return { workouts, exercises, sets, categoryByReferenceId: new Map(), todayDate: "2026-12-15" };
}

beforeEach(() => {
  holder.stats = undefined;
  holder.player = { isLoading: false, card: null };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render() {
  act(() => root.render(<ProfileHeroCard />));
}

const text = () => (container.textContent ?? "").replace(/[\u202f\u00a0]/g, " ");

describe("ProfileHeroCard — la carte joueur", () => {
  it("premier lancement sans données : un squelette, rien d'inventé", () => {
    render();
    expect(container.querySelector("[aria-busy]")).not.toBeNull();
    expect(text()).not.toContain("PEC");
  });

  it("affiche la note, les 6 stats, le blason du rang et la marque à battre en points", () => {
    holder.stats = { xp: 79487, level: 1, total_actions: 0 };
    holder.player = { isLoading: false, card: buildPlayerCard(plateauInput()) };
    render();
    expect(
      container.querySelector('[data-testid="rank-illustration"]')?.getAttribute("data-rank"),
    ).toBe("olympien");
    expect(text()).toContain("Nathan");
    for (const code of ["PEC", "DOS", "ÉPA", "BRA", "JAM", "ABS"]) expect(text()).toContain(code);
    expect(text()).toContain("Prochain +1");
    expect(text()).toContain("Shoulder press");
    expect(text()).toContain("820 pts");
    expect(text()).toContain("60 kg × 11");
    expect(container.querySelector('a[href="/progression"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="ÉPA 50, palier à percer"]')).not.toBeNull();
  });

  it("sans aucune séance : la règle du jeu à la place du radar", () => {
    holder.stats = { xp: 0, level: 1, total_actions: 0 };
    holder.player = {
      isLoading: false,
      card: buildPlayerCard({
        workouts: [],
        exercises: [],
        sets: [],
        categoryByReferenceId: new Map(),
        todayDate: "2026-12-15",
      }),
    };
    render();
    expect(text()).toContain("Ta carte démarre à 40 partout");
    expect(text()).not.toContain("Prochain +1");
  });
});
