// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ADDRESS = "https://exemple.test/functions/v1/receive-scan/cle";
const NOTHING = { isSet: false, last: null, address: null };
const holder = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
  create: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/hooks/useShortcutLink", () => ({
  useShortcutLink: () => ({
    isLoading: false,
    create: { mutate: holder.create, isPending: false },
    remove: { mutate: holder.remove, isPending: false },
    ...holder.state,
  }),
}));

import { ScanLinkCard } from "./ScanLinkCard";

let container: HTMLDivElement;
let root: Root;
const text = () => container.textContent ?? "";
const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(name));
const click = (name: string) => act(async () => button(name)!.click());
const show = (state: object) => {
  holder.state = { ...NOTHING, ...state };
  act(() => root.render(<ScanLinkCard />));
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
  vi.unstubAllGlobals();
});

describe("Scans par raccourci", () => {
  it("rien de réglé : un seul bouton, qui crée l'adresse", async () => {
    show({});
    expect(container.querySelectorAll("button")).toHaveLength(1);
    await click("Commencer");
    expect(holder.create).toHaveBeenCalledOnce();
  });

  it("le prompt copié est complet : l'adresse y est, rien à remplir", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    show({ isSet: true, address: ADDRESS });
    await click("Copier le prompt");
    const prompt: string = writeText.mock.calls[0][0];
    expect(prompt).toContain(`l'URL ${ADDRESS} avec la méthode POST`);
    expect(prompt).toContain("feuille de partage");
    expect(prompt).toContain("Affiche une notification");
  });

  it("le dernier envoi dit ce que l'iPhone a affiché", () => {
    show({
      isSet: true,
      address: ADDRESS,
      last: {
        last_received_at: "2030-05-04T08:20:00Z",
        last_message: "Scan du 4 mai 2030 : 53 chiffres rangés.",
      },
    });
    expect(text()).toContain("Dernier envoi le 4 mai");
    expect(text()).toContain("53 chiffres rangés");
  });

  it("un autre appareil se règle sans éteindre le premier", async () => {
    show({ isSet: true });
    expect(text()).toContain("Le raccourci déjà installé continue de marcher.");
    await click("Régler aussi cet appareil");
    expect(holder.create).toHaveBeenCalledOnce();
    expect(holder.remove).not.toHaveBeenCalled();
  });

  it("couper demande deux touchers", async () => {
    show({ isSet: true, address: ADDRESS });
    await click("Couper la réception");
    expect(holder.remove).not.toHaveBeenCalled();
    await click("Confirmer");
    expect(holder.remove).toHaveBeenCalledOnce();
  });
});
