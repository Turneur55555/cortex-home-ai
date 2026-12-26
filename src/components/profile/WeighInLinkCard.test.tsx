// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ADDRESS = "https://exemple.test/functions/v1/receive-weigh-in/cle";
const holder = vi.hoisted(() => ({
  link: null as null | Record<string, string | null>,
  address: null as string | null,
  create: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@/hooks/useWeighInLink", () => ({
  useWeighInLink: () => ({
    link: holder.link,
    address: holder.address,
    isLoading: false,
    create: { mutate: holder.create, isPending: false },
    remove: { mutate: holder.remove, isPending: false },
  }),
}));

import { WeighInLinkCard } from "./WeighInLinkCard";

const WAITING = { last_sample_at: null, last_received_at: null, last_message: null };
const RECEIVED = {
  last_sample_at: "2026-12-26T06:12:00Z",
  last_received_at: "2026-12-26T06:13:00Z",
  last_message: "Pesée ajoutée : 74,3 kg le 26 décembre.",
};

let container: HTMLDivElement;
let root: Root;
const text = () => container.textContent ?? "";
const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(name));
const click = (name: string) => act(async () => button(name)!.click());
const show = (link: typeof holder.link, address: string | null = ADDRESS) => {
  holder.link = link;
  holder.address = address;
  act(() => root.render(<WeighInLinkCard />));
};

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Pesées automatiques", () => {
  it("rien de réglé : un seul bouton, qui crée l'adresse", async () => {
    show(null);
    await click("Commencer");
    expect(holder.create).toHaveBeenCalledOnce();
  });

  it("en attente : les étapes sont ouvertes et l'adresse se copie", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    show(WAITING);
    expect(text()).toContain("En attente de ta première pesée");
    await click("Copier mon adresse");
    expect(writeText).toHaveBeenCalledWith(ADDRESS);
    vi.unstubAllGlobals();
  });

  it("un envoi mal réglé se lit ici, étapes toujours ouvertes", () => {
    show({
      ...WAITING,
      last_received_at: "2026-12-26T06:13:00Z",
      last_message: "Aucun poids reçu.",
    });
    expect(text()).toContain("Aucun poids reçu.");
    expect(button("Copier mon adresse")).toBeDefined();
  });

  it("une pesée reçue : on lit laquelle, les étapes se replient", () => {
    show(RECEIVED);
    expect(text()).toContain("74,3 kg le 26 décembre");
    expect(button("Copier mon adresse")).toBeUndefined();
  });

  it("autre appareil : l'adresse n'est pas relisible, on en crée une autre", async () => {
    show(WAITING, null);
    expect(button("Copier mon adresse")).toBeUndefined();
    await click("Créer une adresse pour cet appareil");
    expect(holder.create).toHaveBeenCalledOnce();
  });

  it("couper demande deux touchers", async () => {
    show(WAITING);
    await click("Couper la réception");
    expect(holder.remove).not.toHaveBeenCalled();
    await click("Confirmer");
    expect(holder.remove).toHaveBeenCalledOnce();
  });
});
