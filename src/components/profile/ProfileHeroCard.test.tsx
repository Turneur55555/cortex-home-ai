// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { buildPlayerCard, type PlayerCardInput } from "@/lib/fitness/rpg/playerCard";

/**
 * La carte joueur de l'Accueil : note globale et 6 stats avec leur jauge, aucune condition
 * (26/12/2026). Les règles sont testées dans
 * `lib/fitness/rpg/playerCard.test.ts` ; ici on vérifie ce que la carte DIT.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const holder = vi.hoisted(() => ({
  player: { isLoading: false, card: null } as unknown,
}));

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

import { ProfileHeroCard } from "./ProfileHeroCard";

let container: HTMLDivElement;
let root: Root;

/** Trente séances d'épaule recopiées à 60 kg × 10 : ÉPA arrêtée au palier 60, sans marque. */
function plateauInput(): PlayerCardInput {
  const workouts = [];
  const exercises = [];
  const sets = [];
  for (let i = 0; i < 30; i++) {
    const id = `w${i}`;
    workouts.push({
      id,
      date: `2026-11-${String(i + 1).padStart(2, "0")}`,
      status: "completed",
      name: "Épaule",
      discipline: "muscu",
    });
    exercises.push({ id: `${id}e`, workout_id: id, name: "Shoulder press", position: 0 });
    for (let k = 0; k < 8; k++)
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

  it("montre la note et les 6 stats, sans aucune condition", () => {
    holder.player = { isLoading: false, card: buildPlayerCard(plateauInput()) };
    render();
    expect(text()).not.toMatch(/\brang\b|\bgrade\b|\bXP\b/i);
    expect(text()).toContain("Nathan");
    for (const code of ["PEC", "DOS", "ÉPA", "BRA", "JAM", "ABS"]) expect(text()).toContain(code);
    expect(text()).not.toMatch(/palier|semaine|marque|Prochain|Shoulder press|\d+\/\d+/i);
    expect(container.querySelector('a[href="/progression"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="ÉPA 60"]')).not.toBeNull();
  });

  it("sans aucune séance : la règle du jeu sous la carte", () => {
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
  });
});
