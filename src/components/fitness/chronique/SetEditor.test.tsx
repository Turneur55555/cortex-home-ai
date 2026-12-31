// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { PerformedSet } from "@/lib/fitness/performedSets";
import { heldFor } from "@/lib/fitness/timedSets";

/** Une série d'une séance finie : ses deux chiffres et le pavé. Ce qui n'est pas un nombre n'y passe pas. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { SetEditor } from "./SetEditor";

const onSave = vi.fn();
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  onSave.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const open = (initial: PerformedSet, exerciseName = "Tirage horizontal") =>
  act(() =>
    root.render(
      <SetEditor
        title="Série 1 sur 3"
        exerciseName={exerciseName}
        initial={initial}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    ),
  );
const plain = (raw: string | null) => (raw ?? "").replace(/[\u00a0\u202f]/g, " ");
const button = (name: string) => {
  const all = [...document.body.querySelectorAll("button")];
  const found = all.find((b) => plain(b.getAttribute("aria-label") ?? b.textContent) === name);
  if (!found) throw new Error(`« ${name} » introuvable : ${plain(document.body.textContent)}`);
  return found;
};
const press = (...names: string[]) => names.forEach((name) => act(() => button(name).click()));

describe("SetEditor", () => {
  it("la charge d'abord, puis les répétitions d'un toucher", () => {
    open({ reps: 10, weight: 60 });
    press("6", "2", "Virgule", "5", "10reps", "8", "Enregistrer");
    expect(onSave).toHaveBeenCalledWith({ reps: 8, weight: 62.5 });
  });

  it("au poids du corps, ce sont les répétitions qu'on vient corriger", () => {
    open({ reps: 10, weight: 0 }, "Traction prise neutre");
    press("1", "2", "Enregistrer");
    expect(onSave).toHaveBeenCalledWith({ reps: 12, weight: 0 });
  });

  it("une série sans répétitions ne s'enregistre pas ; sans charge notée, si", () => {
    open({ reps: null, weight: null }, "Traction prise neutre");
    expect(button("Enregistrer").disabled).toBe(true);
    press("0", "Enregistrer");
    expect(onSave).not.toHaveBeenCalled();
    press("Effacer", "9", "Enregistrer");
    expect(onSave).toHaveBeenCalledWith({ reps: 9, weight: null });
  });

  it("un exercice qui se tient se compte au temps, écrit comme une répétition tenue", () => {
    open({ ...heldFor(45), weight: 0 }, "Planche");
    press("1", "3", "0", "Enregistrer");
    expect(onSave).toHaveBeenCalledWith({ ...heldFor(90), weight: 0 });
    press("Répétitions", "1", "5", "Enregistrer");
    const [last] = onSave.mock.calls.at(-1)!;
    expect(last).toMatchObject({ reps: 15, weight: 0 });
    expect(last.duration_seconds ?? null).toBeNull();
  });
});
