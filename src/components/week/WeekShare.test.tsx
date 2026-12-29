// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { WeeklyReport } from "@/lib/fitness/weeklyReport";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const run = vi.hoisted(() => vi.fn());
const busy = vi.hoisted(() => ({ value: null as null | "share" | "download" }));

vi.mock("@/components/share/useShareImage", () => ({
  useShareImage: () => ({ exportRef: { current: null }, busy: busy.value, run }),
}));

import { WeekShare } from "./WeekShare";

const REPORT: WeeklyReport = {
  weekStart: "2026-09-21",
  weekNumber: 39,
  range: "21 au 27 septembre",
  headline: "Ta meilleure semaine",
  sessions: 5,
  others: null,
  plannedSessions: null,
  sets: 68,
  volumeKg: 18420,
  minutes: null,
  previousVolumeKg: null,
  volumeDeltaPercent: null,
  records: [],
  sentence: null,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  busy.value = null;
  run.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = () => act(() => root.render(<WeekShare report={REPORT} families={[]} />));
const button = () => container.querySelector("button") as HTMLButtonElement;
// Le nœud d'export est hors écran et masqué (aria-hidden) : c'est lui qui est capturé.
const exported = () => container.querySelector('div[aria-hidden="true"]') as HTMLElement;

describe("WeekShare — « Partager ma semaine »", () => {
  it("le bouton est nommé, et lance la capture avec le texte et les dimensions 9:16", () => {
    show();
    expect(button().textContent).toContain("Partager ma semaine");
    act(() => button().click());
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith({
      title: "Ma semaine 39 — Cortex",
      text: "5 séances · 68 séries · 18\u00a0420 kg",
      filename: "cortex-semaine-2026-09-21.png",
      width: 540,
      height: 960,
    });
  });

  it("le nœud d'export porte la carte de la semaine, le corps et la signature « Cortex »", () => {
    show();
    expect(exported().textContent).toContain("Ta meilleure semaine");
    expect(exported().textContent).toContain("Cortex");
    expect(exported().querySelectorAll("svg.rbh").length).toBe(2);
  });

  it("aucun rang ni grade sur l'image", () => {
    show();
    expect(exported().querySelector("img")).toBeNull();
    expect(exported().textContent).not.toMatch(/\brang\b|\bgrade\b/i);
  });

  it("pendant la capture : la ligne le dit", () => {
    busy.value = "share";
    show();
    expect(button().textContent).toContain("Création de l'image");
  });
});
