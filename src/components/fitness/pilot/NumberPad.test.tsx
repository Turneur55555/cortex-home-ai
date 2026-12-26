// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

/** Le pavé de chiffres : ce qui est tapé est ce qui est transmis, ou rien ne l'est. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { NumberPad } from "./NumberPad";

const onSubmit = vi.fn();
const onClose = vi.fn();
let container: HTMLDivElement;
let root: Root;

const open = (
  field: "weight" | "reps" | "time",
  value: number | null,
  onField?: (field: "reps" | "time") => void,
) =>
  act(() =>
    root.render(
      <NumberPad
        field={field}
        value={value}
        onField={onField}
        onSubmit={onSubmit}
        onClose={onClose}
      />,
    ),
  );
const button = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.getAttribute("aria-label") === label || b.textContent?.trim() === label,
  ) as HTMLButtonElement;
const tap = (...labels: string[]) => {
  for (const label of labels) act(() => button(label).click());
};
const typeKey = (key: string) =>
  act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key })));
const shown = () => document.querySelector("[aria-live]")?.textContent;

beforeEach(() => {
  onSubmit.mockReset();
  onClose.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("NumberPad", () => {
  it("une charge se tape avec une virgule, une seule", () => {
    open("weight", 80);
    expect(shown()).toBe("80kg");
    tap("8", "2", "Virgule", "Virgule", "5");
    expect(shown()).toBe("82,5kg");
    tap("OK");
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(82.5);
  });

  it("« Effacer » revient d'un chiffre, puis à la valeur de départ", () => {
    open("weight", 80);
    tap("9", "0", "Effacer");
    expect(shown()).toBe("9kg");
    tap("Effacer");
    expect(shown()).toBe("80kg");
  });

  it("OK sans rien taper ferme, sans rien changer", () => {
    open("reps", 10);
    tap("OK");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("zéro répétition n'est pas une série : OK est refusé", () => {
    open("reps", 10);
    expect(button("Virgule").disabled).toBe(true);
    tap("0");
    expect(button("OK").disabled).toBe(true);
    typeKey("Enter");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("« Au poids du corps » vaut zéro kilo, et ne concerne que la charge", () => {
    open("reps", 10);
    expect(button("Au poids du corps")).toBeUndefined();
    open("weight", 20);
    tap("Au poids du corps");
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(0);
  });

  it("un temps se tape comme sur un minuteur, et part en secondes", () => {
    open("time", 45);
    expect(shown()).toBe("0:45min");
    tap("1");
    expect(shown()).toBe("0:01min");
    tap("3", "0");
    expect(shown()).toBe("1:30min");
    tap("OK");
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(90);
    tap("Effacer", "Effacer", "Effacer", "0");
    expect(button("OK").disabled).toBe(true);
  });

  it("l'effort se compte en répétitions ou au temps, la charge jamais", () => {
    const onField = vi.fn();
    open("reps", 10, onField);
    expect(button("Répétitions").getAttribute("aria-pressed")).toBe("true");
    tap("Temps");
    expect(onField).toHaveBeenCalledExactlyOnceWith("time");
    open("weight", 24);
    expect(button("Temps")).toBeUndefined();
  });

  it("un vrai clavier marche aussi", () => {
    open("weight", null);
    for (const key of ["1", "2", ".", "5", "9", "Backspace", "Enter"]) typeKey(key);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(12.5);
    typeKey("Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
