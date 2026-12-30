// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const holder = vi.hoisted(() => ({
  measures: {
    data: undefined,
    isLoading: false,
    isError: false,
  } as { data?: unknown; isLoading: boolean; isError?: boolean },
  goal: undefined as unknown,
}));

vi.mock("@/hooks/use-fitness", () => ({ useBodyMeasurements: () => holder.measures }));
vi.mock("@/hooks/usePhysicalGoal", () => ({ usePhysicalGoal: () => ({ data: holder.goal }) }));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => "2026-10-01" }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    search,
    children,
    ...rest
  }: {
    to: string;
    search?: { ouvre?: string };
    children: React.ReactNode;
  }) => (
    <a href={search?.ouvre ? `${to}?ouvre=${search.ouvre}` : to} {...rest}>
      {children}
    </a>
  ),
}));

import { CorpsShortcutTile } from "./CorpsShortcutTile";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  holder.measures = { data: [], isLoading: false, isError: false };
  holder.goal = null;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = () => act(() => root.render(<CorpsShortcutTile />));

describe("CorpsShortcutTile", () => {
  it("mène à Corps", () => {
    show();
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/corps");
  });

  it("le nom accessible du lien porte le fait affiché : aucun aria-label ne l'écrase", () => {
    holder.measures = { data: [{ date: "2026-09-29", weight: 78.4 }], isLoading: false };
    show();
    const link = container.querySelector("a");
    expect(link?.hasAttribute("aria-label")).toBe(false);
    expect(link?.textContent).toContain("Corps");
    expect(link?.textContent).toContain("78,4 kg · il y a 2 jours");
  });

  it("sans mesure : invite à en ajouter une, n'invente aucun poids", () => {
    show();
    expect(container.textContent).toContain("Ajoute ta première mesure");
    expect(container.textContent).not.toMatch(/kg/);
  });

  it("dernier poids et sa date, en français (virgule décimale)", () => {
    holder.measures = {
      data: [
        { date: "2026-09-29", weight: 78.4 },
        { date: "2026-09-20", weight: 79.1 },
      ],
      isLoading: false,
    };
    show();
    expect(container.textContent).toContain("78,4 kg");
    expect(container.textContent).toContain("il y a 2 jours");
  });

  it("une mesure sans poids n'est pas lue comme un poids : on prend la plus récente AVEC poids", () => {
    holder.measures = {
      data: [
        { date: "2026-09-30", weight: null, body_fat: 18 },
        { date: "2026-09-27", weight: 80, body_fat: null },
      ],
      isLoading: false,
    };
    show();
    expect(container.textContent).toContain("80 kg");
    expect(container.textContent).toContain("il y a 4 jours");
  });

  it("sans objectif en cours : le poids, et aucune tendance interprétée", () => {
    holder.measures = { data: [{ date: "2026-09-29", weight: 78.4 }], isLoading: false };
    show();
    expect(container.textContent).not.toMatch(/%|objectif|depuis|plateau/i);
  });

  describe("avec un objectif de 75 kg, parti de 80 kg le 1er août", () => {
    beforeEach(() => {
      holder.goal = {
        goal: "fat_loss",
        startedAt: "2026-08-01",
        startingWeightKg: 80,
        targetWeightKg: 75,
      };
    });
    const weigh = (date: string, weight: number) => {
      holder.measures = { data: [{ date, weight }], isLoading: false };
      show();
    };

    it("le poids s'en éloigne : l'Accueil le dit, et mène droit à la courbe", () => {
      weigh("2026-09-29", 82.1);
      expect(container.textContent).toContain("Objectif 75 kg : +2,1 kg depuis le 1er août");
      expect(container.querySelector("b")?.className).toContain("text-warning");
      expect(container.querySelector("a")?.getAttribute("href")).toBe("/corps?ouvre=objectif");
    });

    it("le poids s'en approche : le même fait, sans alerte", () => {
      weigh("2026-09-29", 78);
      expect(container.textContent).toContain("Objectif 75 kg : −2 kg depuis le 1er août");
      expect(container.querySelector("b")?.className).not.toContain("text-warning");
      expect(container.querySelector("a")?.getAttribute("href")).toBe("/corps");
    });

    it("la dernière pesée est trop vieille : aucun progrès annoncé", () => {
      weigh("2026-09-01", 78);
      expect(container.textContent).toContain("78 kg");
      expect(container.textContent).not.toMatch(/objectif|depuis/i);
    });
  });

  it("en erreur (hors ligne) : ne prétend PAS qu'il n'y a aucune mesure, mène simplement à Corps", () => {
    // `useBodyMeasurements` lit le serveur : hors connexion `data` est vide, ce
    // n'est pas « première mesure ».
    holder.measures = { data: undefined, isLoading: false, isError: true };
    show();
    expect(container.textContent).toContain("Voir mes mesures");
    expect(container.textContent).not.toContain("Ajoute ta première mesure");
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/corps");
  });

  it("pendant le chargement : un squelette, pas de « première mesure » trompeur", () => {
    holder.measures = { data: undefined, isLoading: true };
    show();
    expect(container.textContent).not.toContain("Ajoute ta première mesure");
  });
});
