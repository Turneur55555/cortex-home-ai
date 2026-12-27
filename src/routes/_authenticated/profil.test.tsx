// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const holder = vi.hoisted(() => ({
  attention: { conflictCount: 0, blockedCount: 0, total: 0 },
  goal: null as null | Record<string, unknown>,
  goalLoading: false,
  cap: null as null | { startDate: string; status: string; onTrack: boolean },
  totals: null as null | { sessions: number; records: number },
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  Link: ({
    to,
    search,
    children,
    ...rest
  }: {
    to: string;
    search?: { onglet: string };
    children: ReactNode;
  }) => (
    <a href={search ? `${to}?onglet=${search.onglet}` : to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.fr" } }) }));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ pseudo: "Alex" }) }));
vi.mock("@/hooks/useSanteFacts", () => ({
  useSanteFacts: () => ({ physicalGoal: holder.goal, loading: { goal: holder.goalLoading } }),
}));
vi.mock("@/hooks/useGoalCap", () => ({ useGoalCap: () => ({ cap: holder.cap }) }));
vi.mock("@/hooks/useProgressTotals", () => ({ useProgressTotals: () => holder.totals }));
vi.mock("@/hooks/useSyncAttentionIndicator", () => ({
  useSyncAttentionIndicator: () => holder.attention,
}));
vi.mock("@/components/profile/ProfilePhoto", () => ({
  ProfilePhoto: () => <button>photo</button>,
}));
vi.mock("@/components/corps/CapCard", () => ({ CapCard: () => <div data-testid="cap" /> }));
vi.mock("@/components/corps/GoalConflictCard", () => ({ GoalConflictCard: () => null }));
vi.mock("@/components/corps/MealJournalCard", () => ({
  MealJournalCard: (props: object) => <div data-testid="journal">{JSON.stringify(props)}</div>,
}));

import { Route } from "./profil";

const Page = (Route as unknown as { options: { component: () => ReactNode } }).options.component;
let container: HTMLDivElement;
let root: Root;
const show = () => act(() => root.render(<Page />));
const doors = () => [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));

beforeEach(() => {
  Object.assign(holder, {
    attention: { conflictCount: 0, blockedCount: 0, total: 0 },
    goal: null,
    goalLoading: false,
    cap: null,
    totals: null,
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Profil", () => {
  it("rien ne s'est perdu en réunissant Profil et Corps : chaque page garde sa porte", () => {
    show();
    expect(doors()).toEqual([
      "/reglages",
      "/corps?onglet=objectif",
      "/corps?onglet=mesures",
      "/corps?onglet=sante",
      "/progression",
      "/dressing",
      "/livres",
    ]);
  });

  it("tant que l'objectif se lit, rien ne s'affiche dessous : une carte pourrait encore s'intercaler", () => {
    holder.goalLoading = true;
    show();
    expect(container.querySelector('[data-testid="cap"]')).not.toBeNull();
    expect(doors()).toEqual(["/reglages"]);
  });

  it("une synchronisation qui attend une décision se lit, et mène aux Réglages", () => {
    holder.attention = { conflictCount: 0, blockedCount: 1, total: 1 };
    show();
    const link = [...container.querySelectorAll("a")].find((a) =>
      a.textContent?.includes("1 action attend ta décision"),
    );
    expect(link?.getAttribute("href")).toBe("/reglages");
  });

  it("l'objectif et les totaux se lisent sans rien ouvrir", () => {
    holder.goal = { targetWeightKg: 75.5, targetBodyFatPercent: 14 };
    holder.totals = { sessions: 40, records: 1 };
    show();
    expect(container.textContent).toContain("75,5 kg et 14 % de masse grasse");
    expect(container.textContent).toContain("40 séances, 1 record");
  });

  it("la grille des repas ne parle d'un écart que s'il y en a un", () => {
    const journal = () =>
      JSON.parse(container.querySelector('[data-testid="journal"]')!.textContent!);
    holder.cap = { startDate: "2026-03-02", status: "ready", onTrack: false };
    show();
    expect(journal()).toEqual({ since: "2026-03-02", explainsGap: true });
    holder.cap = { startDate: "2026-03-02", status: "ready", onTrack: true };
    show();
    expect(journal().explainsGap).toBe(false);
    holder.cap = { startDate: "2026-03-02", status: "early", onTrack: false };
    show();
    expect(journal().explainsGap).toBe(false);
  });
});
