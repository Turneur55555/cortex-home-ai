// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const holder = vi.hoisted(() => ({
  updatePseudo: vi.fn(),
  updatePrefs: vi.fn(),
  link: null as null | Record<string, string | null>,
  backup: null as null | { createdAt: string; late: boolean },
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }));
vi.mock("@tanstack/react-router", () => ({ Link: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.fr" } }) }));
vi.mock("@/hooks/useProfile", () => ({
  useProfile: () => ({ pseudo: "Alex", updatePseudo: holder.updatePseudo }),
}));
vi.mock("@/hooks/useUserPreferences", () => ({
  useUserPreferences: () => ({
    prefs: { height_cm: 180, animations_enabled: true },
    update: holder.updatePrefs,
  }),
}));
vi.mock("@/hooks/useWeighInLink", () => ({
  useWeighInLink: () => ({ link: holder.link, isLoading: false }),
}));
vi.mock("@/hooks/useLastBackup", () => ({ useLastBackup: () => ({ data: holder.backup }) }));
vi.mock("@/components/profile/ProfilePhoto", () => ({ ProfilePhoto: () => null }));
vi.mock("@/components/profile/SyncStatusCard", () => ({ SyncStatusCard: () => null }));
vi.mock("@/lib/health/appleHealth", () => ({ parseAppleHealthZip: vi.fn() }));
vi.mock("@/lib/health/importAppleHealth", () => ({ importAppleHealth: vi.fn() }));
vi.mock("@/lib/health/exportData", () => ({ exportCsvZip: vi.fn(), exportJson: vi.fn() }));

import { HealthDataPanel } from "./HealthDataPanel";
import { PersonalizationPanel } from "./PersonalizationPanel";

let container: HTMLDivElement;
let root: Root;
const row = (title: string) =>
  [...container.querySelectorAll("button, label, section > div > div")].find((el) =>
    el.textContent?.startsWith(title),
  );
const open = (title: string) => act(async () => (row(title) as HTMLButtonElement).click());
const alert = () => document.querySelector('[role="alert"]')?.textContent;
/** Le panneau s'affiche dans un portail : on écrit dans son champ, puis on enregistre. */
const submit = (text: string) =>
  act(async () => {
    const input = document.querySelector<HTMLInputElement>('[role="dialog"] input')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });

beforeEach(() => {
  vi.clearAllMocks();
  holder.link = null;
  holder.backup = null;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Réglages › Toi", () => {
  beforeEach(() => act(() => root.render(<PersonalizationPanel />)));

  it("le nom se vérifie avant de partir", async () => {
    await open("Photo et nom");
    await submit("Al");
    expect(alert()).toBe("Il faut au moins 3 lettres.");
    expect(holder.updatePseudo).not.toHaveBeenCalled();
    await submit("  Alexis ");
    expect(holder.updatePseudo).toHaveBeenCalledWith("Alexis");
  });

  it("un enregistrement raté se dit dans le panneau", async () => {
    holder.updatePseudo.mockRejectedValueOnce(new Error("Failed to fetch"));
    await open("Photo et nom");
    await submit("Alexis");
    expect(alert()).toBe("Pas enregistré : vérifie ta connexion.");
  });

  it("la taille accepte la virgule, refuse l'absurde, et s'efface", async () => {
    await open("Taille");
    await submit("18");
    expect(alert()).toContain("entre 100 et 250 cm");
    await submit("180,5");
    expect(holder.updatePrefs).toHaveBeenLastCalledWith({ height_cm: 180.5 });
    await open("Taille");
    await submit("");
    expect(holder.updatePrefs).toHaveBeenLastCalledWith({ height_cm: null });
  });

  it("aucun interrupteur « Vibrations » là où l'appareil ne sait pas vibrer", () => {
    expect(row("Animations")).toBeDefined();
    expect(row("Vibrations")).toBeUndefined();
  });
});

describe("Réglages › Tes données", () => {
  const show = () => act(() => root.render(<HealthDataPanel />));

  it("les pesées automatiques disent où elles en sont", () => {
    show();
    expect(row("Pesées automatiques")?.textContent).toContain("À régler");
    holder.link = { last_received_at: null };
    show();
    expect(row("Pesées automatiques")?.textContent).toContain("En attente");
    holder.link = { last_received_at: new Date().toISOString() };
    show();
    expect(row("Pesées automatiques")?.textContent).toMatch(/Ce matin|Aujourd'hui/);
  });

  it("une sauvegarde en retard se voit, une sauvegarde inconnue ne s'invente pas", () => {
    show();
    expect(container.textContent).not.toContain("Sauvegarde du dimanche");
    holder.backup = { createdAt: "2026-03-08T03:00:00Z", late: true };
    show();
    expect(container.textContent).toContain("Sauvegarde du dimanche8 mars");
    expect(container.querySelector(".text-destructive")?.textContent).toBe("8 mars");
  });
});
