// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MUSCLE_FAMILIES, type MuscleFamilyId } from "@/lib/fitness/chronicles";
import { heatToLibData, MUSCLE_TO_LIB_SLUG } from "@/lib/fitness/mapping/reactBodyHighlighter.map";
import type { Heat, HeatedFamily } from "@/lib/fitness/weekBoard";
import { BodyHeat } from "./BodyHeat";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

const families = (heat: Partial<Record<MuscleFamilyId, Heat>>): HeatedFamily[] =>
  MUSCLE_FAMILIES.map(({ id, name }) => ({ id, name, volume: 0, sets: 0, heat: heat[id] ?? 0 }));
const fills = () =>
  [...container.querySelectorAll("polygon")].map((polygon) => (polygon as SVGElement).style.fill);

describe("heatToLibData", () => {
  it("un muscle sans travail est omis, les autres gardent leur intensité", () => {
    expect(heatToLibData((muscle) => (muscle === "dos" ? 4 : 0))).toEqual([
      { name: "dos", muscles: ["upper-back"], frequency: 4 },
    ]);
    expect(heatToLibData((muscle) => (muscle === "epaules" ? 2 : 0))[0].muscles).toEqual([
      "front-deltoids",
      "back-deltoids",
    ]);
  });
});

describe("BodyHeat", () => {
  it("chaque muscle dessiné appartient à une famille", () => {
    const covered = new Set(MUSCLE_FAMILIES.flatMap((family) => [...family.muscles] as string[]));
    expect(Object.keys(MUSCLE_TO_LIB_SLUG).filter((muscle) => !covered.has(muscle))).toEqual([]);
  });

  it("sans travail, le corps reste éteint ; une famille travaillée s'allume à sa chaleur", () => {
    act(() => root.render(<BodyHeat families={families({})} />));
    expect(new Set(fills())).toEqual(new Set(["var(--heat-0)"]));
    act(() => root.render(<BodyHeat families={families({ dos: 4, bras: 1 })} />));
    expect(new Set(fills())).toEqual(new Set(["var(--heat-0)", "var(--heat-1)", "var(--heat-4)"]));
  });

  it("toucher un muscle ouvre sa famille ; la tête, rien", () => {
    const onFamily = vi.fn();
    act(() => root.render(<BodyHeat families={families({ dos: 4 })} onFamily={onFamily} />));
    const lit = [...container.querySelectorAll("polygon")].find(
      (polygon) => (polygon as SVGElement).style.fill === "var(--heat-4)",
    )!;
    act(() => {
      lit.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onFamily).toHaveBeenCalledWith("dos");
  });
});
