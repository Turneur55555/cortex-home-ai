// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * L'affiche de record partagée. Ce test existe parce que, du 31/07/2026 à la remise en état, cette
 * affiche a circulé avec un montage de diagnostic iOS (deux <img> bruts sur fond vert, dont un chargé
 * depuis un domaine tiers, et un panneau de mesures) à la place de l'illustration officielle — et
 * qu'aucun test ne regardait ce qu'elle contient.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shareImage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/share/shareImage", () => ({ shareImage }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ExerciseRecordShareSheet } from "./ExerciseRecordShareSheet";

const BEST = { weight: 122.5, reps: 5, oneRM: 140, seconds: 0 };

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();

beforeEach(() => {
  shareImage.mockReset().mockResolvedValue("shared");
  onClose.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root.render(<ExerciseRecordShareSheet exerciseName="Squat" best={BEST} onClose={onClose} />),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const body = () => document.body;
const buttonByText = (label: string) =>
  [...body().querySelectorAll("button")].find((b) =>
    b.textContent?.includes(label),
  ) as HTMLButtonElement;
const click = async (button: HTMLButtonElement) =>
  act(async () => {
    button.click();
  });

describe("ExerciseRecordShareSheet — ce que contient l'affiche", () => {
  it("aucune image, aucun montage de diagnostic, ni rang ni grade", () => {
    expect(body().querySelectorAll("img")).toHaveLength(0);
    expect(body().innerHTML).not.toMatch(/placehold\.co|DEBUG|lime/i);
    expect(body().textContent).not.toMatch(/\brang\b|\bgrade\b/i);
  });

  it("le nom de l'exercice et le record, tels quels", () => {
    const text = body().textContent ?? "";
    expect(text).toContain("Squat");
    expect(text).toContain("122,5");
    expect(text).toContain("Record battu");
  });
});

describe("ExerciseRecordShareSheet — le partage", () => {
  it("la carte capturée est signée « Cortex »", async () => {
    await click(buttonByText("Partager"));
    expect(shareImage).toHaveBeenCalledTimes(1);
    const node = shareImage.mock.calls[0][0] as HTMLElement;
    expect(node.textContent).toContain("Cortex");
    expect(node.textContent).toContain("Squat");
  });

  it("Partager : texte signé, fichier cortex-record.png, cacheBust conservé", async () => {
    await click(buttonByText("Partager"));
    expect(shareImage.mock.calls[0][1]).toEqual({
      title: "Record battu — Cortex",
      text: "Squat : 122,5 kg × 5 💪",
      filename: "cortex-record.png",
      cacheBust: true,
      backgroundColor: "#050505",
    });
  });

  it("le bouton d'enregistrement n'ouvre jamais la feuille de partage", async () => {
    const download = [...body().querySelectorAll("button")].find(
      (b) => !b.textContent?.trim() && b.getAttribute("aria-label") !== "Fermer",
    ) as HTMLButtonElement;
    await click(download);
    expect(shareImage.mock.calls[0][1]).toMatchObject({ mode: "download", cacheBust: true });
  });

  it("Échap ferme l'affiche", () => {
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
