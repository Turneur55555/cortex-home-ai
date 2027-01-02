// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ADDRESS = "https://exemple.test/functions/v1/receive-activity/cle";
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

import { readActivity } from "../../../supabase/functions/receive-activity/activity.ts";
import { ActivityLinkCard } from "./ActivityLinkCard";

let container: HTMLDivElement;
let root: Root;
const text = () => container.textContent ?? "";
const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(name));
const click = (name: string) => act(async () => button(name)!.click());
const show = (state: object) => {
  holder.state = { ...NOTHING, ...state };
  act(() => root.render(<ActivityLinkCard />));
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

describe("Pouls et pas automatiques", () => {
  it("le prompt copié est complet : les cinq horaires, l'adresse, et les champs que lit le serveur", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    show({ isSet: true, address: ADDRESS });
    await click("Copier le prompt");
    const prompt: string = writeText.mock.calls[0][0];
    expect(prompt).toContain("à 9:00, 12:00, 14:00, 20:00 et 23:30");
    expect(prompt).toContain(`l'URL ${ADDRESS} avec la méthode POST`);
    const fields = [...prompt.matchAll(/^- (\w+) :/gm)].map(([, field]) => field);
    const body = Object.fromEntries(
      fields.map((field) => [field, field.startsWith("date_") ? "4 mai 2030 à 00:00" : "50"]),
    );
    expect(readActivity(body, new Date("2030-05-04T18:00:00Z"))).toEqual({
      days: [{ date: "2030-05-04", steps: 50, resting_hr: 50, hrv_ms: 50 }],
      problems: [],
    });
  });

  it("le dernier envoi dit les chiffres reçus", () => {
    show({
      isSet: true,
      address: ADDRESS,
      last: { last_received_at: "2030-05-04T18:00:00Z", last_message: "Le 4 mai : 8 432 pas." },
    });
    expect(text()).toContain("Dernier envoi le 4 mai");
    expect(text()).toContain("8 432 pas");
  });
});
