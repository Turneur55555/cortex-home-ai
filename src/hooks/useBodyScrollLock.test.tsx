// @vitest-environment jsdom
import { expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { useBodyScrollLock } from "./useBodyScrollLock";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Lock() {
  useBodyScrollLock();
  return null;
}

it("deux écrans superposés, fermés dans n'importe quel ordre : la page redéfile à la fin", () => {
  const root = createRoot(document.createElement("div"));
  const show = (below: boolean, above: boolean) =>
    act(() =>
      root.render(
        <>
          {below && <Lock key="below" />}
          {above && <Lock key="above" />}
        </>,
      ),
    );
  document.body.style.overflow = "auto";
  show(true, true);
  expect(document.body.style.overflow).toBe("hidden");
  show(false, true);
  expect(document.body.style.overflow).toBe("hidden");
  show(false, false);
  expect(document.body.style.overflow).toBe("auto");

  // Tout l'écran se démonte d'un coup.
  show(true, true);
  act(() => root.unmount());
  expect(document.body.style.overflow).toBe("auto");
});
