// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ShareableSession } from "@/lib/fitness/sessionShare";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shareImage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/share/shareImage", () => ({ shareImage }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { SessionRecapScreen } from "./SessionRecapScreen";

const exercise = (id: string, name: string, count: number, weight: number) => ({
  id,
  name,
  sets: null,
  reps: null,
  weight: null,
  exercise_sets: Array.from({ length: count }, (_, i) => ({
    id: `${id}-${i}`,
    set_number: i + 1,
    reps: 10,
    weight,
    completed: true,
  })),
});
const SESSION = {
  id: "w1",
  name: "Épaules",
  date: "2026-09-30",
  gym_location: "On Air",
  duration_minutes: 48,
  discipline: "muscu",
  exercises: [
    exercise("e1", "Développé militaire", 5, 40),
    exercise("e2", "Élévations latérales", 10, 12.5),
  ],
} as unknown as ShareableSession;

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();
const show = (isEnd: boolean) =>
  act(() => root.render(<SessionRecapScreen session={SESSION} isEnd={isEnd} onClose={onClose} />));

beforeEach(() => {
  shareImage.mockReset().mockResolvedValue("shared");
  onClose.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const plain = (raw: string | null) => (raw ?? "").replace(/[\u00a0\u202f]/g, " ");
const exportNode = () =>
  document.body.querySelector('div[aria-hidden="true"].pointer-events-none') as HTMLElement;
const button = (name: string) =>
  [...document.body.querySelectorAll("button")].find((b) => b.textContent?.includes(name));

describe("SessionRecapScreen — l'image d'une séance (G28)", () => {
  it("la fiche dit la séance : son nom, son jour, sa salle, ses chiffres et ses exercices", () => {
    show(true);
    const card = plain(exportNode().textContent);
    expect(card).toContain("Épaules");
    expect(card).toContain("Mercredi 30 septembre, On Air");
    expect(card).toContain("3,3 tsoulevées");
    expect(card).toContain("15séries");
    expect(card).toContain("48 minà la salle");
    expect(card).toContain("Développé militaire5 × 1040 kg");
    expect(card).toContain("Élévations latérales10 × 1012,5 kg");
  });

  it("signée du mot-marque, plus d'« iCortex » ; ni rang, ni grade, ni photo", () => {
    show(true);
    expect(exportNode().textContent).toContain("Cortex");
    expect(document.body.textContent).not.toMatch(/icortex/i);
    expect(exportNode().querySelectorAll("img")).toHaveLength(0);
    expect(exportNode().textContent).not.toMatch(/\brang\b|grade|\bXP\b/i);
  });

  it("« Partager » capture le nœud 9:16, avec le texte et le nom de fichier de cette séance", async () => {
    show(false);
    await act(async () => button("Partager")!.click());
    expect(shareImage).toHaveBeenCalledTimes(1);
    const [node, options] = shareImage.mock.calls[0];
    expect(node).toBe(exportNode().firstElementChild);
    expect({ ...options, text: plain(options.text) }).toEqual({
      title: "Épaules — Cortex",
      text: "Épaules : 15 séries · 3 250 kg 💪",
      filename: "cortex-seance-2026-09-30.png",
      width: 540,
      height: 960,
      backgroundColor: "#050505",
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([
    [true, "Terminer"],
    [false, "Fermer"],
  ])("en fin de séance : %s, on sort par « %s », sans rien partager", (isEnd, name) => {
    show(isEnd);
    act(() => button(name)!.click());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(shareImage).not.toHaveBeenCalled();
  });
});
