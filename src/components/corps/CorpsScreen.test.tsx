// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@/components/corps/CorpsOverview", () => ({
  CorpsOverview: () => <div data-testid="overview" />,
}));
vi.mock("@/routes/_authenticated/fitness/CorpsTab", () => ({
  CorpsTab: () => <div data-testid="tab-mesures" />,
}));
vi.mock("@/components/corps/SanteView", () => ({
  SanteView: ({ part }: { part: string }) => <div data-testid={`tab-${part}`} />,
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    search,
    replace,
    children,
    ...rest
  }: {
    to: string;
    search?: { onglet: string };
    replace?: boolean;
    children: React.ReactNode;
  }) => (
    <a href={`${to}?onglet=${search?.onglet}`} data-replace={String(replace === true)} {...rest}>
      {children}
    </a>
  ),
}));

import { CorpsScreen } from "./CorpsScreen";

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

const show = (onglet: Parameters<typeof CorpsScreen>[0]["onglet"]) =>
  act(() => root.render(<CorpsScreen onglet={onglet} />));
const q = (id: string) => container.querySelector(`[data-testid="${id}"]`);
const links = () => Array.from(container.querySelectorAll("nav a"));

describe("CorpsScreen — Objectif | Mesures | Santé", () => {
  it("trois onglets, des LIENS vers /corps?onglet=, qui REMPLACENT l'historique", () => {
    show("mesures");
    expect(
      links().map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("data-replace")]),
    ).toEqual([
      ["Objectif", "/corps?onglet=objectif", "true"],
      ["Mesures", "/corps?onglet=mesures", "true"],
      ["Santé", "/corps?onglet=sante", "true"],
    ]);
  });

  it.each([
    ["objectif", "tab-objectif"],
    ["mesures", "tab-mesures"],
    ["sante", "tab-sante"],
  ] as const)("l'onglet %s affiche son contenu, et lui seul", (onglet, shown) => {
    show(onglet);
    for (const id of ["tab-objectif", "tab-mesures", "tab-sante"]) {
      expect(q(id) !== null, id).toBe(id === shown);
    }
  });

  it("l'onglet courant porte aria-current, les autres jamais", () => {
    show("sante");
    expect(links().map((a) => a.getAttribute("aria-current"))).toEqual([null, null, "page"]);
  });

  it("sans onglet demandé : la page courte, sans barre d'onglets", () => {
    show(undefined);
    expect(q("overview")).not.toBeNull();
    expect(links()).toHaveLength(0);
  });

  it("depuis un détail, un lien ramène à la page courte", () => {
    show("sante");
    expect(q("overview")).toBeNull();
    expect(container.querySelector('a[aria-label="Retour à Corps"]')).not.toBeNull();
  });
});
